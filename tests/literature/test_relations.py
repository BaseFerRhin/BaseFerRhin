"""Relations inférées : preuve verbatim, vocabulaire fermé, provenance, séparation du graphe de référence."""

from __future__ import annotations

import json

import pytest

from src.literature import liens as L
from src.literature import relations as R

SITES = [
    {"id": "SITE-a1", "nom": "Brumath", "commune": "Brumath", "variantes": [], "type_site": "nécropole", "pays": "FR"},
    {"id": "SITE-b1", "nom": "Breisach am Rhein", "commune": "Breisach am Rhein", "variantes": [], "type_site": "habitat", "pays": "DE"},
    {"id": "SITE-b2", "nom": "Breisach am Rhein", "commune": "Breisach am Rhein", "variantes": [], "type_site": "nécropole", "pays": "DE"},
]
IDX = L.index_toponymes(SITES)


def P(texte, pid="PASS-1"):
    return {"passage_id": pid, "texte": texte}


def test_regle_type_extracted_avec_citation_verbatim():
    p = P("On a fouillé une nécropole de Brumath en 1940.")
    rels = R.extraire_regles([p], IDX)
    assert [(r.sujet, r.predicat, r.objet, r.provenance) for r in rels] == [("Brumath", "est_de_type", "nécropole", "EXTRACTED")]
    assert rels[0].citation in p["texte"] and rels[0].candidats == ("SITE-a1",)


def test_regle_date_extracted():
    p = P("La nécropole de Brumath, fouillée en 1940, date de l'époque hallstattienne.")
    rels = R.extraire_regles([p], IDX)
    assert any(r.predicat == "datee_de" and r.objet.lower().startswith("hallstatt") for r in rels)


def test_sujet_qui_nest_pas_un_site_ecarte():
    rapport = R.Rapport()
    rels = R.extraire_regles([P("Un sanctuaire de Mithra et des dépôts du Permien.")], IDX, rapport)
    assert rels == [] and rapport.ecartees["sujet_non_site"] >= 1


def test_homonymes_donnent_ambiguous():
    rels = R.extraire_regles([P("Une nécropole de Breisach am Rhein.")], IDX)
    assert [r.provenance for r in rels] == ["AMBIGUOUS"]
    assert set(rels[0].candidats) == {"SITE-b1", "SITE-b2"}
    assert rels[0].confiance < R.CONFIANCE["INFERRED"]


def _modele(reponse):
    return lambda prompt: json.dumps(reponse)


PASSAGE = P("Le tumulus de Brumath a livré une épée en fer et des fibules. Il fut fouillé par M. de Ring.")


def test_modele_citation_verbatim_inferred():
    rep = {"relations": [{"sujet": "Brumath", "predicat": "contient_mobilier", "objet": "une épée en fer",
                          "citation": "Le tumulus de Brumath a livré une épée en fer et des fibules."}]}
    rels = R.extraire_modele([PASSAGE], _modele(rep), IDX)
    assert [(r.sujet, r.provenance) for r in rels] == [("Brumath", "INFERRED")]
    assert rels[0].candidats == ("SITE-a1",)


def test_modele_citation_absente_du_passage_ecartee():
    rep = {"relations": [{"sujet": "Brumath", "predicat": "contient_mobilier", "objet": "un casque",
                          "citation": "Brumath a livré un casque en bronze."}]}
    rapport = R.Rapport()
    assert R.extraire_modele([PASSAGE], _modele(rep), IDX, rapport) == []
    assert rapport.ecartees["citation_absente_du_passage"] == 1


def test_modele_predicat_inconnu_ecarte():
    rep = {"relations": [{"sujet": "Brumath", "predicat": "est_la_capitale_de", "objet": "fibules",
                          "citation": "Le tumulus de Brumath a livré une épée en fer et des fibules."}]}
    rapport = R.Rapport()
    assert R.extraire_modele([PASSAGE], _modele(rep), IDX, rapport) == []
    assert rapport.ecartees["predicat_inconnu"] == 1


def test_modele_sujet_ou_objet_hors_citation_ecarte():
    rep = {"relations": [{"sujet": "Strasbourg", "predicat": "contient_mobilier", "objet": "fibules",
                          "citation": "Le tumulus de Brumath a livré une épée en fer et des fibules."}]}
    rapport = R.Rapport()
    assert R.extraire_modele([PASSAGE], _modele(rep), IDX, rapport) == []
    assert rapport.ecartees["sujet_ou_objet_hors_citation"] == 1


def test_modele_reponse_non_json_ou_mal_formee():
    rapport = R.Rapport()
    assert R.extraire_modele([PASSAGE], lambda _p: "pas du json", IDX, rapport) == []
    assert rapport.ecartees["reponse_non_json"] == 1
    assert R.extraire_modele([PASSAGE], _modele({"relations": "oups"}), IDX) == []
    assert R.extraire_modele([PASSAGE], _modele({"relations": [{"sujet": 1}]}), IDX) == []


def test_aucune_validation_automatique_et_contraintes_sqlite(tmp_path):
    con = R.ouvrir(tmp_path / "r.sqlite")
    rels = R.extraire_regles([P("Une nécropole de Brumath.")], IDX)
    assert R.remplacer(con, "regles", rels) == 1
    assert R.remplacer(con, "regles", rels) == 1  # idempotent
    assert con.execute("SELECT count(*) FROM relations").fetchone()[0] == 1
    provs = {r[0] for r in con.execute("SELECT provenance FROM relations")}
    assert provs <= set(R.PROVENANCES) and "VERIFIED" not in provs
    with pytest.raises(Exception):
        con.execute("INSERT INTO relations VALUES ('x','s','predicat_libre','o','EXTRACTED',1,'p','c','e','[]','t')")
    with pytest.raises(Exception):
        con.execute("INSERT INTO relations VALUES ('y','s','est_de_type','o','VALIDATED',1,'p','c','e','[]','t')")


def test_extraction_n_ecrit_pas_dans_neo4j(tmp_path):
    try:
        from src.graph import neo4j_local as N

        avant = N.query("MATCH (n) RETURN count(n)")["rows"][0][0]
        rel_avant = N.query("MATCH ()-[r]->() RETURN count(r)")["rows"][0][0]
    except Exception:  # noqa: BLE001 — Neo4j arrêté : test ignoré
        pytest.skip("Neo4j arrêté")
    con = R.ouvrir(tmp_path / "r.sqlite")
    R.remplacer(con, "regles", R.extraire_regles([P("Une nécropole de Brumath.")], IDX))
    R.remplacer(con, "ollama", R.extraire_modele([PASSAGE], _modele({"relations": []}), IDX))
    assert N.query("MATCH (n) RETURN count(n)")["rows"][0][0] == avant
    assert N.query("MATCH ()-[r]->() RETURN count(r)")["rows"][0][0] == rel_avant
