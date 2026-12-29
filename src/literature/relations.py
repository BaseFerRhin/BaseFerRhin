"""Relations extraites du texte, dans un magasin SÉPARÉ du graphe de référence.

``data/literature/relations.sqlite`` ne contient que des relations « à vérifier » : jamais fusionnées
avec Neo4j, jamais promues en faits (aucune validation automatique).

Deux passes :
1. règles déterministes (motifs explicites du texte) → provenance EXTRACTED ;
2. extraction par un modèle Ollama local (JSON strict) → INFERRED, uniquement si la citation du
   modèle figure telle quelle dans le passage ; AMBIGUOUS si le sujet désigne plusieurs sites.
"""

from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import urllib.request
from collections import Counter
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from .config import DATA_DIR, OLLAMA_URL
from .liens import normaliser

RELATIONS_DB = DATA_DIR / "relations.sqlite"

# Vocabulaire fermé (à valider avec les archéologues, voir design.md).
PREDICATS = ("datee_de", "est_de_type", "contient_mobilier", "fouille_par", "situe_pres_de")
PROVENANCES = ("EXTRACTED", "INFERRED", "AMBIGUOUS")
CONFIANCE = {"EXTRACTED": 0.9, "INFERRED": 0.5, "AMBIGUOUS": 0.3}  # heuristique, non calibrée

_ESPACES = re.compile(r"\s+")
_TYPES = "nécropole|necropole|tumulus|oppidum|habitat|sanctuaire|atelier|dépôt|depot|enceinte"
# Toponyme : mots capitalisés (sensible à la casse malgré re.I sur le reste du motif)
_TOPO = (
    r"(?-i:[A-ZÀ-Ý][\wÀ-ÿ'’]+"
    r"(?:(?:[-\s]|\s(?:am|im|bei|sur|sous|lès|en|de|la|le|du)\s)[A-ZÀ-Ý][\wÀ-ÿ'’]+){0,3})"
)
# Débuts de « toponymes » qui sont en réalité des périodes, des articles ou des mots génériques.
_FAUX_TOPO = frozenset(
    "bronze hallstatt la le les haut bas moyen age neolithique tene gallo romain fer fig figure nord sud est ouest".split()
)
_PERIODE = (
    r"(?:Hallstatt(?:ien(?:ne)?)?(?:\s+[CD]\s?\d?)?|La\s+Tène(?:\s+(?:ancienne|moyenne|finale|[A-D]\s?\d?))?|"
    r"Bronze\s+final)"
)

# « nécropole de Brumath »
_RE_TYPE = re.compile(rf"\b(?P<type>{_TYPES})s?\s+(?:de|du|d['’]|des)\s*(?P<topo>{_TOPO})", re.I)
# « nécropole de Brumath … de l'époque hallstattienne » (même phrase, ≤ 120 caractères sans point)
_RE_DATE = re.compile(
    rf"\b(?P<type>{_TYPES})s?\s+(?:de|du|d['’]|des)\s*(?P<topo>{_TOPO})[^.;\n]{{0,120}}?"
    rf"(?:\bdat[ée]e?s?\s+(?:de|du|d['’])\s*(?:la\s+|l['’])?|(?:de|du)\s+l['’]époque\s+|\bde\s+la\s+période\s+)"
    rf"(?P<periode>{_PERIODE})",
    re.I,
)


@dataclass(frozen=True)
class Relation:
    sujet: str
    predicat: str
    objet: str
    provenance: str
    passage_id: str
    citation: str
    extracteur: str
    candidats: tuple[str, ...] = ()  # site_id possibles pour le sujet (AMBIGUOUS si plusieurs)

    @property
    def rel_id(self) -> str:
        h = hashlib.sha256(f"{self.sujet}|{self.predicat}|{self.objet}|{self.passage_id}".encode()).hexdigest()
        return f"REL-{h[:16]}"

    @property
    def confiance(self) -> float:
        return CONFIANCE[self.provenance]


@dataclass
class Rapport:
    passages: int = 0
    gardees: Counter = field(default_factory=Counter)  # par provenance
    ecartees: Counter = field(default_factory=Counter)  # par motif


def _compact(s: str) -> str:
    return _ESPACES.sub(" ", s).strip()


def _provenance(candidats: tuple[str, ...], defaut: str) -> str:
    return "AMBIGUOUS" if len(candidats) > 1 else defaut


def _topo_valide(topo: str) -> bool:
    mots = normaliser(topo).split()
    return bool(mots) and mots[0] not in _FAUX_TOPO and len(normaliser(topo)) >= 4


def _candidats(sujet: str, idx: dict[str, set[str]] | None) -> tuple[str, ...]:
    return tuple(sorted(idx.get(normaliser(sujet), ()))) if idx else ()


# ── Passe 1 : règles déterministes ──────────────────────────────────────

def extraire_regles(
    passages: Iterable[dict], idx: dict[str, set[str]] | None = None, rapport: Rapport | None = None
) -> list[Relation]:
    """Motifs explicites. Si `idx` (toponymes des sites) est fourni, le sujet doit désigner un site connu :
    « sanctuaire de Mithra » (dieu) ou « dépôts du Permien » (période) ne sont pas des lieux."""
    out: dict[str, Relation] = {}
    for p in passages:
        texte = p["texte"]
        for m in _RE_TYPE.finditer(texte):
            topo = _compact(m.group("topo"))
            if not _topo_valide(topo):
                continue
            cands = _candidats(topo, idx)
            if idx is not None and not cands:
                if rapport is not None:
                    rapport.ecartees["sujet_non_site"] += 1
                continue
            r = Relation(topo, "est_de_type", m.group("type").lower(), _provenance(cands, "EXTRACTED"),
                         p["passage_id"], _compact(m.group(0)), "regles:type", cands)
            out.setdefault(r.rel_id, r)
        for m in _RE_DATE.finditer(texte):
            topo = _compact(m.group("topo"))
            if not _topo_valide(topo):
                continue
            cands = _candidats(topo, idx)
            if idx is not None and not cands:
                if rapport is not None:
                    rapport.ecartees["sujet_non_site"] += 1
                continue
            r = Relation(topo, "datee_de", _compact(m.group("periode")), _provenance(cands, "EXTRACTED"),
                         p["passage_id"], _compact(m.group(0)), "regles:date", cands)
            out.setdefault(r.rel_id, r)
    return list(out.values())


# ── Passe 2 : modèle local, JSON strict, citation verbatim ───────────────

PROMPT = """Tu extrais des relations archéologiques d'un passage de la Carte archéologique de la Gaule.
Réponds UNIQUEMENT par un JSON : {{"relations": [{{"sujet": "...", "predicat": "...", "objet": "...", "citation": "..."}}]}}
Prédicats autorisés : {predicats}.
Règles : « citation » est copiée MOT POUR MOT depuis le passage (une phrase ou un fragment) ; « sujet » et « objet »
y figurent. N'invente rien ; si rien n'est explicite, renvoie {{"relations": []}}.

Passage :
{passage}
"""


def appeler_ollama(prompt: str, modele: str, url: str = OLLAMA_URL) -> str:
    req = urllib.request.Request(
        f"{url}/api/chat",
        data=json.dumps(
            {"model": modele, "messages": [{"role": "user", "content": prompt}], "stream": False,
             "format": "json", "options": {"temperature": 0}}
        ).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.load(r)["message"]["content"]


def valider_proposition(prop: dict, passage: dict, rapport: Rapport | None = None) -> dict | None:
    """Garde-fous : prédicat du vocabulaire, citation verbatim, sujet/objet présents dans la citation."""
    def ecarter(motif: str):
        if rapport is not None:
            rapport.ecartees[motif] += 1
        return None

    if not isinstance(prop, dict) or not all(isinstance(prop.get(k), str) and prop[k].strip() for k in ("sujet", "predicat", "objet", "citation")):
        return ecarter("format_invalide")
    if prop["predicat"] not in PREDICATS:
        return ecarter("predicat_inconnu")
    texte, citation = _compact(passage["texte"]), _compact(prop["citation"])
    if citation not in texte:
        return ecarter("citation_absente_du_passage")
    bas = normaliser(citation)
    if normaliser(prop["sujet"]) not in bas or normaliser(prop["objet"]) not in bas:
        return ecarter("sujet_ou_objet_hors_citation")
    return {"sujet": _compact(prop["sujet"]), "predicat": prop["predicat"], "objet": _compact(prop["objet"]), "citation": citation}


def extraire_modele(
    passages: Iterable[dict],
    appel: Callable[[str], str],
    idx: dict[str, set[str]] | None = None,
    rapport: Rapport | None = None,
    extracteur: str = "ollama",
) -> list[Relation]:
    out: dict[str, Relation] = {}
    for p in passages:
        try:
            brut = json.loads(appel(PROMPT.format(predicats=", ".join(PREDICATS), passage=p["texte"])))
            props = brut.get("relations", []) if isinstance(brut, dict) else []
        except (ValueError, OSError):
            if rapport is not None:
                rapport.ecartees["reponse_non_json"] += 1
            continue
        for prop in props if isinstance(props, list) else []:
            v = valider_proposition(prop, p, rapport)
            if not v:
                continue
            cands = _candidats(v["sujet"], idx)
            r = Relation(v["sujet"], v["predicat"], v["objet"], _provenance(cands, "INFERRED"),
                         p["passage_id"], v["citation"], extracteur, cands)
            out.setdefault(r.rel_id, r)
    return list(out.values())


# ── Stockage SQLite (distinct de Neo4j) ──────────────────────────────────

SCHEMA = f"""
CREATE TABLE IF NOT EXISTS relations (
  rel_id TEXT PRIMARY KEY, sujet TEXT NOT NULL, predicat TEXT NOT NULL
    CHECK (predicat IN ({",".join(repr(p) for p in PREDICATS)})),
  objet TEXT NOT NULL,
  provenance TEXT NOT NULL CHECK (provenance IN ('EXTRACTED','INFERRED','AMBIGUOUS')),
  confiance REAL NOT NULL, passage_id TEXT NOT NULL, citation TEXT NOT NULL,
  extracteur TEXT NOT NULL, candidats TEXT NOT NULL DEFAULT '[]', cree_le TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS relations_passage ON relations(passage_id);
"""


def ouvrir(chemin: Path | str | None = None) -> sqlite3.Connection:
    chemin = Path(chemin) if chemin else RELATIONS_DB
    chemin.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(chemin)
    con.executescript(SCHEMA)
    return con


def remplacer(con: sqlite3.Connection, extracteur_prefixe: str, relations: list[Relation]) -> int:
    """Remplace les relations d'une famille d'extracteurs (ex. « regles »), idempotent."""
    maintenant = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with con:
        con.execute("DELETE FROM relations WHERE extracteur LIKE ?", (f"{extracteur_prefixe}%",))
        con.executemany(
            "INSERT OR REPLACE INTO relations VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            [(r.rel_id, r.sujet, r.predicat, r.objet, r.provenance, r.confiance, r.passage_id, r.citation,
              r.extracteur, json.dumps(list(r.candidats)), maintenant) for r in relations],
        )
    return len(relations)
