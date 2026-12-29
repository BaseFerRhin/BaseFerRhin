"""Liens passage → site : méthodes, provenance, homonymes, idempotence, lecture seule."""

from __future__ import annotations

import pytest

from src.literature import liens as L

SITES = [
    {"id": "SITE-a1", "nom": "Brumath", "commune": "Brumath", "variantes": [], "type_site": "nécropole", "pays": "FR"},
    {"id": "SITE-b1", "nom": "Breisach am Rhein", "commune": "Breisach am Rhein", "variantes": [], "type_site": "habitat", "pays": "DE"},
    {"id": "SITE-b2", "nom": "Breisach am Rhein", "commune": "Breisach am Rhein", "variantes": [], "type_site": "nécropole", "pays": "DE"},
    {"id": "SITE-c1", "nom": "Sélestat", "commune": "Sélestat", "variantes": ["Schlettstadt"], "type_site": "sanctuaire", "pays": "FR"},
    {"id": "SITE-d1", "nom": "375 apr. J.-C. (groupes 2 et 4 de W. Hübener)", "commune": "375 apr", "variantes": [], "type_site": "habitat", "pays": "FR"},
]


def P(pid, texte, doc="DOC-1"):
    return {"passage_id": pid, "doc_id": doc, "texte": texte}


def test_toponyme_unique_extracted_et_accents():
    idx = L.index_toponymes(SITES)
    liens = L.liens_toponyme([P("PASS-1", "Les fouilles de BRUMATH ont livré des tumulus.")], idx)
    assert [(lien.site_id, lien.provenance, lien.score) for lien in liens] == [("SITE-a1", "EXTRACTED", 1.0)]
    avec_accent = L.liens_toponyme([P("PASS-2", "Le sanctuaire de Selestat est mentionné.")], idx)
    assert [(lien.site_id, lien.provenance) for lien in avec_accent] == [("SITE-c1", "EXTRACTED")]


def test_variante_de_nom():
    liens = L.liens_toponyme([P("PASS-3", "Schlettstadt, Fundort.")], L.index_toponymes(SITES))
    assert [lien.site_id for lien in liens] == ["SITE-c1"]


def test_homonymes_ambigus_sans_choix():
    liens = L.liens_toponyme([P("PASS-4", "Nécropole de Breisach am Rhein.")], L.index_toponymes(SITES))
    assert {lien.site_id for lien in liens} == {"SITE-b1", "SITE-b2"}
    assert all(lien.provenance == "AMBIGUOUS" and lien.score == 0.5 for lien in liens)
    assert "2 candidats" in liens[0].detail


def test_noms_parasites_ignores():
    idx = L.index_toponymes(SITES)
    assert not any("375" in k for k in idx)
    assert L.liens_toponyme([P("PASS-5", "Le bas Rhin et le haut pays.")], idx) == []


def test_ref_graphe_extracted():
    notice = "En lisière de forêt, s'étend un établissement romain.\nPlusieurs indices et découvertes confirment l'occupation."
    refs = [{"site_id": "SITE-a1", "kind": "cag67", "texte": "Intro.\n" + notice + "\nSuite de la notice."}]
    ps = [P("PASS-6", notice), P("PASS-7", "Texte sans rapport avec la notice, assez long pour passer le seuil minimal."),
          P("PASS-8", notice, doc="DOC-autre")]
    liens = L.liens_ref_graphe(ps, refs, {"cag67": "DOC-1"})
    assert [(lien.passage_id, lien.site_id, lien.methode, lien.provenance, lien.score) for lien in liens] == [
        ("PASS-6", "SITE-a1", "ref_graphe", "EXTRACTED", 1.0)
    ]


def test_semantique_inferred_au_dessus_du_seuil():
    liens = L.liens_semantiques(
        {"PASS-9": [1.0, 0.0], "PASS-10": [0.0, 1.0]},
        {"SITE-a1": [0.99, 0.1], "SITE-c1": [0.0, -1.0]},
        seuil=0.9,
    )
    assert [(lien.passage_id, lien.site_id, lien.provenance) for lien in liens] == [("PASS-9", "SITE-a1", "INFERRED")]
    assert liens[0].score >= 0.9


def test_recalcul_idempotent_et_provenance_contrainte(tmp_path):
    con = L.ouvrir(tmp_path / "liens.sqlite")
    liens = L.liens_toponyme([P("PASS-1", "Brumath")], L.index_toponymes(SITES))
    assert L.remplacer_liens(con, "toponyme", liens) == 1
    assert L.remplacer_liens(con, "toponyme", liens) == 1
    assert con.execute("SELECT count(*) FROM liens").fetchone()[0] == 1
    with pytest.raises(Exception):
        con.execute("INSERT INTO liens VALUES ('p','s','toponyme',1,'VERIFIED','', 'x')")
    with pytest.raises(ValueError):
        L.remplacer_liens(con, "inconnue", [])


def test_lecture_graphe_refuse_les_ecritures():
    with pytest.raises(ValueError, match="lecture seule"):
        L._lecture(lambda s, p=None: {"rows": []}, "MATCH (s:Site) SET s.x = 1")
    assert L._lecture(lambda s, p=None: {"rows": [[1]]}, "MATCH (s:Site) RETURN count(s)") == [[1]]
