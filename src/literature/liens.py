"""Liens passage → site_id, avec méthode, score et provenance (EXTRACTED / INFERRED / AMBIGUOUS).

Les liens sont écrits dans ``data/literature/liens.sqlite``, jamais dans le graphe Neo4j de
référence (lu uniquement : sites et ``Ref.text``).
"""

from __future__ import annotations

import re
import sqlite3
import unicodedata
from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from . import store
from .config import DATA_DIR

LIENS_DB = DATA_DIR / "liens.sqlite"
METHODES = ("ref_graphe", "toponyme", "semantique")
PROVENANCES = ("EXTRACTED", "INFERRED", "AMBIGUOUS")
SEUIL_SEMANTIQUE = 0.75  # à calibrer sur un échantillon annoté (voir design.md, questions ouvertes)

_ECRITURE = re.compile(r"\b(CREATE|MERGE|SET|DELETE|DETACH|REMOVE|DROP|CALL|FOREACH)\b", re.I)
_MOTS = re.compile(r"[a-z0-9]+")
# Noms trop génériques pour servir de toponyme.
_GENERIQUES = frozenset("haut bas rhin nord sud est ouest saint sainte les des".split())

QueryFn = Callable[[str, dict | None], dict]


@dataclass(frozen=True)
class Lien:
    passage_id: str
    site_id: str
    methode: str
    score: float
    provenance: str
    detail: str = ""


def normaliser(texte: str) -> str:
    """Minuscules, sans accents ni ponctuation, espaces simples."""
    s = unicodedata.normalize("NFD", texte or "")
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return " ".join(_MOTS.findall(s))


def _lecture(query: QueryFn, statement: str, params: dict | None = None) -> list[list]:
    if _ECRITURE.search(statement):
        raise ValueError("Requête d'écriture refusée : le graphe de référence est en lecture seule.")
    return query(statement, params)["rows"]


# ── Lecture du graphe de référence ──────────────────────────────────────

def charger_sites(query: QueryFn) -> list[dict]:
    rows = _lecture(
        query,
        "MATCH (s:Site) RETURN s.site_id AS id, s.nom_site AS nom, s.commune AS commune, "
        "s.variantes_nom AS variantes, s.type_site AS type_site, s.pays AS pays",
    )
    return [
        {"id": r[0], "nom": r[1], "commune": r[2], "variantes": r[3] or [], "type_site": r[4], "pays": r[5]}
        for r in rows
    ]


def charger_refs_texte(query: QueryFn) -> list[dict]:
    rows = _lecture(
        query,
        "MATCH (s:Site)-[:HAS_REF]->(r:Ref) WHERE r.text IS NOT NULL "
        "RETURN s.site_id AS site_id, r.kind AS kind, r.text AS texte",
    )
    return [{"site_id": r[0], "kind": r[1], "texte": r[2]} for r in rows]


# ── Méthode 1 : ref_graphe ──────────────────────────────────────────────

_DOC_PAR_KIND = {"cag67": "cag67", "cag68": "cag68"}


def liens_ref_graphe(passages: Iterable[dict], refs: list[dict], doc_ids: dict[str, str]) -> list[Lien]:
    """Le texte du passage figure dans une Ref.text déjà rattachée à un site dans le graphe."""
    normalises = [(r, normaliser(r["texte"])) for r in refs if r["kind"] in _DOC_PAR_KIND]
    out: list[Lien] = []
    for p in passages:
        empreinte = normaliser(p["texte"])
        if len(empreinte) < 40:
            continue
        for ref, texte in normalises:
            if doc_ids.get(_DOC_PAR_KIND[ref["kind"]]) != p["doc_id"]:
                continue
            if empreinte in texte:
                out.append(Lien(p["passage_id"], ref["site_id"], "ref_graphe", 1.0, "EXTRACTED", "Ref.text"))
    return out


# ── Méthode 2 : toponyme ────────────────────────────────────────────────

def _noms_valides(site: dict) -> set[str]:
    noms = set()
    for brut in [site["nom"], site["commune"], *site["variantes"]]:
        if not brut or len(brut) > 40 or re.search(r"\d", brut):
            continue
        n = normaliser(brut)
        if len(n) >= 4 and n not in _GENERIQUES:
            noms.add(n)
    return noms


def index_toponymes(sites: list[dict]) -> dict[str, set[str]]:
    idx: dict[str, set[str]] = defaultdict(set)
    for s in sites:
        for n in _noms_valides(s):
            idx[n].add(s["id"])
    return idx


def liens_toponyme(passages: Iterable[dict], idx: dict[str, set[str]]) -> list[Lien]:
    """Nom de site, commune ou variante trouvé dans le passage (mots entiers, accents ignorés).

    Un seul site pour ce nom → EXTRACTED ; plusieurs (homonymes) → AMBIGUOUS pour chaque candidat.
    """
    longueur_max = max((len(k.split()) for k in idx), default=1)
    out: dict[tuple[str, str], Lien] = {}
    for p in passages:
        mots = normaliser(p["texte"]).split()
        vus: set[str] = set()
        for taille in range(1, longueur_max + 1):
            for i in range(len(mots) - taille + 1):
                nom = " ".join(mots[i : i + taille])
                if nom in idx and nom not in vus:
                    vus.add(nom)
                    candidats = idx[nom]
                    for site_id in candidats:
                        unique = len(candidats) == 1
                        cle = (p["passage_id"], site_id)
                        lien = Lien(
                            p["passage_id"], site_id, "toponyme",
                            1.0 if unique else round(1 / len(candidats), 3),
                            "EXTRACTED" if unique else "AMBIGUOUS",
                            nom if unique else f"{nom} ({len(candidats)} candidats)",
                        )
                        # un lien univoque l'emporte sur un lien ambigu pour le même couple
                        if cle not in out or (lien.provenance == "EXTRACTED" and out[cle].provenance != "EXTRACTED"):
                            out[cle] = lien
    return list(out.values())


# ── Méthode 3 : semantique ──────────────────────────────────────────────

def _cosinus(a: list[float], b: list[float]) -> float:
    na = sum(x * x for x in a) ** 0.5
    nb = sum(x * x for x in b) ** 0.5
    return sum(x * y for x, y in zip(a, b, strict=True)) / (na * nb) if na and nb else 0.0


def description_site(site: dict) -> str:
    return " ; ".join(x for x in [site["nom"], site["commune"], site["type_site"], site["pays"]] if x)


def liens_semantiques(
    vecteurs_passages: dict[str, list[float]],
    vecteurs_sites: dict[str, list[float]],
    seuil: float = SEUIL_SEMANTIQUE,
    k: int = 3,
) -> list[Lien]:
    """Similarité passage ↔ description du site au-dessus du seuil : INFERRED (k meilleurs par passage)."""
    out: list[Lien] = []
    for pid, vp in vecteurs_passages.items():
        scores = sorted(((_cosinus(vp, vs), sid) for sid, vs in vecteurs_sites.items()), reverse=True)
        for score, sid in scores[:k]:
            if score >= seuil:
                out.append(Lien(pid, sid, "semantique", round(score, 4), "INFERRED", f"cos={score:.3f}"))
    return out


# ── Stockage SQLite ─────────────────────────────────────────────────────

SCHEMA = """
CREATE TABLE IF NOT EXISTS liens (
  passage_id TEXT NOT NULL, site_id TEXT NOT NULL, methode TEXT NOT NULL,
  score REAL NOT NULL, provenance TEXT NOT NULL CHECK (provenance IN ('EXTRACTED','INFERRED','AMBIGUOUS')),
  detail TEXT, cree_le TEXT NOT NULL,
  PRIMARY KEY (passage_id, site_id, methode)
);
CREATE INDEX IF NOT EXISTS liens_site ON liens(site_id);
"""


def ouvrir(chemin: Path | str | None = None) -> sqlite3.Connection:
    chemin = Path(chemin) if chemin else LIENS_DB
    chemin.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(chemin)
    con.executescript(SCHEMA)
    return con


def remplacer_liens(con: sqlite3.Connection, methode: str, liens: list[Lien]) -> int:
    """Remplace tous les liens d'une méthode (recalcul idempotent) ; renvoie le nombre écrit."""
    if methode not in METHODES:
        raise ValueError(f"méthode inconnue : {methode}")
    maintenant = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with con:
        con.execute("DELETE FROM liens WHERE methode = ?", (methode,))
        con.executemany(
            "INSERT OR REPLACE INTO liens VALUES (?,?,?,?,?,?,?)",
            [(lien.passage_id, lien.site_id, lien.methode, lien.score, lien.provenance, lien.detail, maintenant) for lien in liens],
        )
    return len(liens)


def lire_passages(db) -> list[dict]:
    return store.table_passages(db).search().select(["passage_id", "doc_id", "texte"]).limit(10**9).to_list()
