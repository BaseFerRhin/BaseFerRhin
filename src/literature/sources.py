"""Lecteurs de sources : un document → des unités de texte (page ou notice) avec leur fichier."""

from __future__ import annotations

import hashlib
import re
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

from .config import CAG67_OCR_DIR, CAG68_TEXT, REPO_ROOT


@dataclass(frozen=True)
class Document:
    doc_id: str
    titre: str
    chemin: str  # relatif au dépôt
    sha256: str
    type: str
    langues: str
    pages: int | None


@dataclass(frozen=True)
class Unite:
    """Texte indexable : `fichier` est celui auquel les offsets des passages se rapportent."""

    cle: str  # identifie l'unité dans le document (page_0100, notice_001…)
    page_pdf: int | None
    section: str | None
    fichier: str  # relatif au dépôt
    texte: str
    decalage: int = 0  # position de `texte` dans `fichier` (notices CAG 68)


def _rel(p: Path) -> str:
    try:
        return str(p.resolve().relative_to(REPO_ROOT))
    except ValueError:
        return str(p)


def _sha_fichiers(fichiers: list[Path]) -> str:
    h = hashlib.sha256()
    for f in fichiers:
        h.update(f.name.encode())
        h.update(f.read_bytes())
    return h.hexdigest()


def _doc_id(cle: str) -> str:
    return "DOC-" + hashlib.sha256(cle.encode()).hexdigest()[:10]


# ── CAG 67 : une page OCR par fichier ───────────────────────────────────

def lire_cag67(dossier: Path = CAG67_OCR_DIR) -> tuple[Document, list[Unite]] | None:
    fichiers = sorted(dossier.glob("page_*.txt"))
    if not fichiers:
        return None
    unites = []
    for f in fichiers:
        m = re.search(r"page_(\d+)\.txt$", f.name)
        unites.append(
            Unite(
                cle=f.stem,
                page_pdf=int(m.group(1)),
                section=None,
                fichier=_rel(f),
                texte=f.read_text(encoding="utf-8"),
            )
        )
    doc = Document(
        doc_id=_doc_id("cag67"),
        titre="Carte archéologique de la Gaule 67 — Le Bas-Rhin (Flotté, Fuchs, 2000)",
        chemin=_rel(dossier),
        sha256=_sha_fichiers(fichiers),
        type="ocr_pages",
        langues="fr",
        pages=len(fichiers),
    )
    return doc, unites


# ── CAG 68 : texte continu, notices « NNN - Commune » ───────────────────

_NOTICE = re.compile(r"^(\d{3})\s*-\s*(.+)$", re.MULTILINE)


def lire_cag68(chemin: Path = CAG68_TEXT) -> tuple[Document, list[Unite]] | None:
    if not chemin.exists():
        return None
    texte = chemin.read_text(encoding="utf-8")
    repères = [(m.start(), f"{m.group(1)} - {m.group(2).strip()}", m.group(1)) for m in _NOTICE.finditer(texte)]
    bornes = [(0, "Introduction", "intro")] + repères if not repères or repères[0][0] > 0 else repères
    unites = []
    for n, (debut, section, cle) in enumerate(bornes):
        fin = bornes[n + 1][0] if n + 1 < len(bornes) else len(texte)
        unites.append(
            Unite(
                cle=f"notice_{cle}_{n}",
                page_pdf=None,
                section=section,
                fichier=_rel(chemin),
                texte=texte[debut:fin],
                decalage=debut,
            )
        )
    doc = Document(
        doc_id=_doc_id("cag68"),
        titre="Carte archéologique de la Gaule 68 — Le Haut-Rhin (Zehner)",
        chemin=_rel(chemin),
        sha256=hashlib.sha256(chemin.read_bytes()).hexdigest(),
        type="texte_continu",
        langues="fr",
        pages=None,
    )
    return doc, unites


LECTEURS = {"cag67": lire_cag67, "cag68": lire_cag68}


def lire_toutes(noms: list[str] | None = None) -> Iterator[tuple[str, Document, list[Unite]]]:
    for nom, lecteur in LECTEURS.items():
        if noms and nom not in noms:
            continue
        res = lecteur()
        if res:
            yield nom, res[0], res[1]
