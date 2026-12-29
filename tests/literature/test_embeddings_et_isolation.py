"""Embeddings locaux (modèle mocké) et isolation vis-à-vis de DuckDB et Neo4j."""

from __future__ import annotations

import ast

import pytest

from src.literature import embeddings, indexer, sources, store
from src.literature.config import REPO_ROOT


@pytest.fixture()
def db(tmp_path, monkeypatch):
    d = tmp_path / "ocr"
    d.mkdir()
    (d / "page_0001.txt").write_text("Brumath nécropole hallstattienne.\n" * 30, encoding="utf-8")
    monkeypatch.setattr(sources, "LECTEURS", {"cag67": lambda: sources.lire_cag67(d)})
    base = store.connecter(tmp_path / "lance")
    indexer.indexer(base)
    return base


def _faux(dim=8):
    return lambda textes, modele="m", url="x": [[float(len(t) % 7 + i) for i in range(dim)] for t in textes]


def test_vecteurs_ajoutes_une_seule_fois(db, monkeypatch):
    monkeypatch.setattr(embeddings, "embarquer", _faux())
    n = embeddings.calculer_vecteurs(db, "bge-m3", lot=4)
    assert n == store.table_passages(db).count_rows() > 0
    assert embeddings.calculer_vecteurs(db, "bge-m3") == 0
    assert store.lire_meta(db, "embedding_model") == "bge-m3"
    assert store.lire_meta(db, "embedding_dim") == "8"


def test_modele_different_refuse(db, monkeypatch):
    monkeypatch.setattr(embeddings, "embarquer", _faux())
    embeddings.calculer_vecteurs(db, "bge-m3")
    with pytest.raises(embeddings.ModeleDifferent):
        embeddings.calculer_vecteurs(db, "autre-modele")
    assert embeddings.calculer_vecteurs(db, "autre-modele", reset=True) > 0


def test_modele_absent_message_explicite(monkeypatch):
    import urllib.error

    def boom(*a, **k):
        raise urllib.error.HTTPError("u", 404, "nf", {}, None)

    monkeypatch.setattr(embeddings.urllib.request, "urlopen", boom)
    with pytest.raises(embeddings.ModeleIndisponible, match="ollama pull"):
        embeddings.embarquer(["x"], "bge-m3")


def test_adresse_locale_par_defaut():
    assert embeddings.OLLAMA_URL.startswith("http://127.0.0.1") or embeddings.OLLAMA_URL.startswith("http://localhost")


def test_le_paquet_n_importe_ni_duckdb_ni_neo4j():
    interdits = {"duckdb", "neo4j", "py2neo"}
    for f in (REPO_ROOT / "src" / "literature").glob("*.py"):
        for noeud in ast.walk(ast.parse(f.read_text(encoding="utf-8"))):
            noms = []
            if isinstance(noeud, ast.Import):
                noms = [a.name.split(".")[0] for a in noeud.names]
            elif isinstance(noeud, ast.ImportFrom) and noeud.module:
                noms = [noeud.module.split(".")[0]]
            assert not interdits & set(noms), f"{f.name} importe {interdits & set(noms)}"
