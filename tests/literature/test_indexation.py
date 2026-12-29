"""Pipeline d'indexation de la littérature : passages tracés, idempotence, qualité."""

from __future__ import annotations

from pathlib import Path

import pytest

from src.literature import indexer, sources, store
from src.literature.chunking import decouper, detecter_langue, passage_id, qualite_ocr
from src.literature.config import REPO_ROOT

LOREM_FR = (
    "Le site de Brumath a livré une nécropole de l'époque hallstattienne avec plusieurs tumulus "
    "fouillés par la Société pour la conservation des monuments historiques d'Alsace. "
)


def _pages(tmp_path: Path, n: int = 3) -> Path:
    d = tmp_path / "ocr"
    d.mkdir()
    for i in range(1, n + 1):
        lignes = [LOREM_FR[k : k + 55] for k in range(0, len(LOREM_FR), 55)] * 4
        (d / f"page_{i:04d}.txt").write_text("CAG 67/1\n\n" + "\n".join(lignes), encoding="utf-8")
    return d


@pytest.fixture()
def corpus(tmp_path, monkeypatch):
    dossier = _pages(tmp_path)
    monkeypatch.setattr(sources, "LECTEURS", {"cag67": lambda: sources.lire_cag67(dossier)})
    return dossier, store.connecter(tmp_path / "lance")


def test_decoupage_offsets_exacts_et_plafond():
    texte = "\n".join(f"ligne {i} " + "mot " * 12 for i in range(60))
    morceaux = decouper(texte)
    assert len(morceaux) > 1
    for m in morceaux:
        assert texte[m.debut : m.fin] == m.texte
        assert len(m.texte) <= 900
    # chevauchement : chaque morceau recouvre le précédent
    assert all(b.debut < a.fin for a, b in zip(morceaux, morceaux[1:], strict=False))


def test_ligne_trop_longue_coupee_sans_perte():
    texte = "mot " * 600
    morceaux = decouper(texte)
    assert all(len(m.texte) <= 900 for m in morceaux)
    assert all(texte[m.debut : m.fin] == m.texte for m in morceaux)


def test_langue_et_qualite():
    assert detecter_langue("Das Gräberfeld wurde von der Gesellschaft nach dem Krieg untersucht.") == "de"
    assert detecter_langue(LOREM_FR) == "fr"
    assert qualite_ocr(LOREM_FR)[0] == "ok"
    assert qualite_ocr("#@%& 1234 ~~~ |||| 5678 ¤¤ ## 99")[0] == "faible"


def test_passages_ne_franchissent_pas_une_page(corpus):
    dossier, db = corpus
    indexer.indexer(db)
    for p in store.table_passages(db).search().limit(10**6).to_list():
        fichier = REPO_ROOT / p["source_fichier"] if not Path(p["source_fichier"]).is_absolute() else Path(p["source_fichier"])
        assert fichier.read_text(encoding="utf-8")[p["offset_debut"] : p["offset_fin"]] == p["texte"]
        assert p["page_pdf"] is not None and p["doc_id"].startswith("DOC-")
        assert p["passage_id"].startswith("PASS-")


def test_reindexation_idempotente(corpus):
    _, db = corpus
    r1 = indexer.indexer(db)
    n = store.table_passages(db).count_rows()
    ids = {p["passage_id"] for p in store.table_passages(db).search().limit(10**6).to_list()}
    r2 = indexer.indexer(db)
    assert r1.passages == n and r2.ignores == 1 and r2.passages == 0
    assert store.table_passages(db).count_rows() == n
    r3 = indexer.indexer(db, force=True)
    assert r3.remplaces == 1 and store.table_passages(db).count_rows() == n
    assert {p["passage_id"] for p in store.table_passages(db).search().limit(10**6).to_list()} == ids


def test_document_modifie_remplace_ses_passages(corpus):
    dossier, db = corpus
    indexer.indexer(db)
    avant = {p["passage_id"] for p in store.table_passages(db).search().limit(10**6).to_list()}
    (dossier / "page_0001.txt").write_text("Texte entièrement différent sur Seltz.\n", encoding="utf-8")
    r = indexer.indexer(db)
    assert r.remplaces == 1
    apres = {p["passage_id"] for p in store.table_passages(db).search().limit(10**6).to_list()}
    assert avant.isdisjoint(apres)  # le sha256 du document fait partie de l'identifiant


def test_passage_id_deterministe():
    assert passage_id("abc", "page_1", 0, 10) == passage_id("abc", "page_1", 0, 10)
    assert passage_id("abc", "page_1", 0, 10) != passage_id("abd", "page_1", 0, 10)


def test_plein_texte_toponyme(corpus):
    _, db = corpus
    indexer.indexer(db)
    res = store.table_passages(db).search("Brumath", query_type="fts").limit(3).to_list()
    assert res and all("Brumath" in r["texte"] for r in res)


def test_notices_cag68(tmp_path):
    f = tmp_path / "t.txt"
    f.write_text("Intro du volume.\n001 - Algolsheim\nTexte A.\n002 - Altenach\nTexte B.\n", encoding="utf-8")
    doc, unites = sources.lire_cag68(f)
    assert [u.section for u in unites] == ["Introduction", "001 - Algolsheim", "002 - Altenach"]
    passages = indexer.passages_du_document(doc, unites)
    assert all(p["page_pdf"] is None and p["section"] for p in passages)
    texte = f.read_text(encoding="utf-8")
    assert all(texte[p["offset_debut"] : p["offset_fin"]] == p["texte"] for p in passages)


def test_donnees_reelles_tracables():
    res = sources.lire_cag67()
    if res is None:
        pytest.skip("OCR CAG 67 absent")
    doc, unites = res
    passages = indexer.passages_du_document(doc, unites[:40])
    assert passages
    for p in passages[:200]:
        assert (REPO_ROOT / p["source_fichier"]).read_text(encoding="utf-8")[p["offset_debut"] : p["offset_fin"]] == p["texte"]
