"""Indexation : documents → passages tracés → LanceDB (idempotent)."""

from __future__ import annotations

from dataclasses import dataclass, field

from . import store
from .chunking import decouper, detecter_langue, passage_id, qualite_ocr
from .sources import Document, Unite, lire_toutes


@dataclass
class Rapport:
    documents: int = 0
    ignores: int = 0
    remplaces: int = 0
    passages: int = 0
    ocr_faible: int = 0
    langues: dict[str, int] = field(default_factory=dict)


def passages_du_document(doc: Document, unites: list[Unite]) -> list[dict]:
    """Passages d'un document ; `texte == contenu_du_fichier[offset_debut:offset_fin]`."""
    lignes = []
    for u in unites:
        for m in decouper(u.texte):
            debut, fin = u.decalage + m.debut, u.decalage + m.fin
            qualite, score = qualite_ocr(m.texte)
            lignes.append(
                {
                    "passage_id": passage_id(doc.sha256, u.cle, debut, fin),
                    "doc_id": doc.doc_id,
                    "page_pdf": u.page_pdf,
                    "section": u.section,
                    "source_fichier": u.fichier,
                    "offset_debut": debut,
                    "offset_fin": fin,
                    "texte": m.texte,
                    "langue": detecter_langue(m.texte),
                    "qualite_ocr": qualite,
                    "score_ocr": score,
                }
            )
    return lignes


def indexer(db, noms: list[str] | None = None, force: bool = False) -> Rapport:
    rapport = Rapport()
    docs, passages = store.table_documents(db), store.table_passages(db)
    for _nom, doc, unites in lire_toutes(noms):
        rapport.documents += 1
        existant = docs.search().where(f"doc_id = '{doc.doc_id}'").limit(1).to_list()
        if existant and existant[0]["sha256"] == doc.sha256 and not force:
            rapport.ignores += 1
            continue
        if existant:
            rapport.remplaces += 1
            passages.delete(f"doc_id = '{doc.doc_id}'")
            docs.delete(f"doc_id = '{doc.doc_id}'")
        lignes = passages_du_document(doc, unites)
        docs.add([doc.__dict__])
        if lignes:
            passages.add(lignes)
        rapport.passages += len(lignes)
        rapport.ocr_faible += sum(1 for p in lignes if p["qualite_ocr"] == "faible")
        for p in lignes:
            rapport.langues[p["langue"]] = rapport.langues.get(p["langue"], 0) + 1
    if rapport.passages:
        store.creer_index_plein_texte(db)
    return rapport
