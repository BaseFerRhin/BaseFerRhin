"""Stockage LanceDB (embarqué) : documents, passages, vecteurs, métadonnées."""

from __future__ import annotations

from pathlib import Path

import lancedb
import pyarrow as pa
from lancedb.index import FTS

from .config import LANCE_DIR

SCHEMA_DOCUMENTS = pa.schema(
    [
        ("doc_id", pa.string()),
        ("titre", pa.string()),
        ("chemin", pa.string()),
        ("sha256", pa.string()),
        ("type", pa.string()),
        ("langues", pa.string()),
        ("pages", pa.int32()),
    ]
)

SCHEMA_PASSAGES = pa.schema(
    [
        ("passage_id", pa.string()),
        ("doc_id", pa.string()),
        ("page_pdf", pa.int32()),
        ("section", pa.string()),
        ("source_fichier", pa.string()),
        ("offset_debut", pa.int64()),
        ("offset_fin", pa.int64()),
        ("texte", pa.string()),
        ("langue", pa.string()),
        ("qualite_ocr", pa.string()),
        ("score_ocr", pa.float32()),
    ]
)

SCHEMA_META = pa.schema([("cle", pa.string()), ("valeur", pa.string())])


def connecter(chemin: Path | str | None = None):
    chemin = Path(chemin) if chemin else LANCE_DIR
    chemin.mkdir(parents=True, exist_ok=True)
    return lancedb.connect(str(chemin))


def _table(db, nom: str, schema: pa.Schema):
    if db.table_exists([nom]):
        return db.open_table(nom)
    return db.create_table(nom, schema=schema)


def table_documents(db):
    return _table(db, "documents", SCHEMA_DOCUMENTS)


def table_passages(db):
    return _table(db, "passages", SCHEMA_PASSAGES)


def table_meta(db):
    return _table(db, "meta", SCHEMA_META)


def lire_meta(db, cle: str) -> str | None:
    rows = table_meta(db).search().where(f"cle = '{cle}'").limit(1).to_list()
    return rows[0]["valeur"] if rows else None


def ecrire_meta(db, cle: str, valeur: str) -> None:
    t = table_meta(db)
    t.delete(f"cle = '{cle}'")
    t.add([{"cle": cle, "valeur": valeur}])


def creer_index_plein_texte(db) -> None:
    t = table_passages(db)
    if t.count_rows() == 0:
        return
    t.create_index(
        "texte",
        config=FTS(base_tokenizer="simple", language="French", stem=True, ascii_folding=True),
        replace=True,
    )
