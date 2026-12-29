"""Revue humaine des sites issus de la CAG 67/1 (src/quality/cag67.py)."""

from __future__ import annotations

import json

import duckdb
import pytest

from src.quality.cag67 import build_cag67_items
from src.quality.review import build_review, write_review_reports

CAG = "CAG67-67-008-003"


@pytest.fixture()
def db(tmp_path):
    path = tmp_path / "sites.duckdb"
    con = duckdb.connect(str(path))
    con.execute(
        "CREATE TABLE sites(site_id VARCHAR, nom_site VARCHAR, commune VARCHAR,"
        " type_site VARCHAR, x_l93 DOUBLE, y_l93 DOUBLE)"
    )
    con.execute("CREATE TABLE phases(site_id VARCHAR, periode VARCHAR)")
    con.execute(
        "CREATE TABLE cag_sites(site_id VARCHAR, cag_id VARCHAR, text VARCHAR, type_site VARCHAR,"
        " page_start INTEGER, statut_doublon VARCHAR, confiance VARCHAR, precision_loc VARCHAR,"
        " date_debut_fouille VARCHAR)"
    )
    con.execute(
        "CREATE TABLE cag_matches(site_id VARCHAR, source VARCHAR, file VARCHAR, row VARCHAR,"
        " lieu_dit VARCHAR, periode VARCHAR, type VARCHAR, matched_on VARCHAR)"
    )
    con.executemany(
        "INSERT INTO sites VALUES (?,?,?,?,?,?)",
        [
            (CAG, "Altorf", "Altorf", "nécropole", 100.0, 100.0),
            ("CAG67-67-001-001", "Achenheim", "Achenheim", "habitat", None, None),
            ("SITE-a", "Altorf, Lange Stein", "ALTORF", "nécropole", 103.0, 104.0),
            ("SITE-b", "Colmar", "Colmar", "habitat", 5.0, 5.0),
        ],
    )
    con.executemany(
        "INSERT INTO phases VALUES (?,?)",
        [(CAG, "Hallstatt"), (CAG, "Hallstatt"), ("SITE-a", "Hallstatt")],
    )
    con.executemany(
        "INSERT INTO cag_sites VALUES (?,?,?,?,?,?,?,?,?)",
        [
            (CAG, "67-008 3* (013)", "Texte intégral.", "nécropole", 156, "DOUBLON_PROBABLE",
             "faible", "exact", "1965"),
            ("CAG67-67-001-001", "67-001 1* (001)", "Autre notice.", "habitat", 154, "UNIQUE",
             "moyen", "centroïde", None),
            # Notice hors application : ne doit pas entrer dans la revue.
            ("CAG67-67-999-001", "67-999", "Hors périmètre.", "habitat", 600, "UNIQUE",
             "moyen", None, None),
        ],
    )
    con.execute(
        "INSERT INTO cag_matches VALUES"
        f" ('{CAG}','necropoles','necro.xlsx','2','Lange Stein','Ha D','nécropole','lange stein')"
    )
    con.close()
    return path


def test_une_question_par_site_cag_avec_texte_integral(db):
    items = build_cag67_items(db)
    assert [i["site_id"] for i in items] == ["CAG67-67-001-001", CAG]
    for i in items:
        assert i["status"] == "open"
        assert i["sources"][0]["kind"] == "cag67"
    assert items[1]["sources"][0]["text"] == "Texte intégral."
    assert "p. 156" in items[1]["sources"][0]["label"]


def test_doublon_probable_liste_les_candidats(db):
    unique, doublon = build_cag67_items(db)
    assert (unique["category"], doublon["category"]) == ("notice CAG", "doublon")
    kinds = [s["kind"] for s in doublon["sources"]]
    assert kinds == ["cag67", "rapprochement", "base"]
    assert "ligne 2" in doublon["sources"][1]["label"]
    # Commune comparée sans tenir compte de la casse ; Colmar n'est pas candidat.
    assert "SITE-a" in doublon["sources"][2]["label"]
    assert doublon["sources"][2]["distance_m"] == 5.0
    assert len(unique["sources"]) == 1


def test_base_sans_table_cag(tmp_path):
    p = tmp_path / "vide.duckdb"
    duckdb.connect(str(p)).close()
    assert build_cag67_items(p) == []


def test_revue_ajoute_les_sites_cag_a_la_synthese(db):
    verification = {"total_sites": 2, "sites": [{"site_id": "SITE-a", "verdict": "ok"}]}
    review = build_review({}, verification, {}, build_cag67_items(db))
    assert review["summary"]["total_sites"] == 4
    assert review["summary"]["open_questions"] == 2
    assert review["summary"]["cag67"] == {"doublon": 1, "notice CAG": 1}


def test_regenerer_conserve_les_propositions_humaines(db, tmp_path):
    review = build_review({}, {"total_sites": 0, "sites": []}, {}, build_cag67_items(db))
    _, trail_path = write_review_reports(review, tmp_path)
    trail = json.loads(trail_path.read_text(encoding="utf-8"))
    proposition = {"action": "correction:doublon", "site_id": CAG, "before": None,
                   "after": "doublon de SITE-a", "status": "proposée"}
    trail["modifications"].append(proposition)
    trail_path.write_text(json.dumps(trail), encoding="utf-8")

    write_review_reports(review, tmp_path)
    write_review_reports(review, tmp_path)
    after = json.loads(trail_path.read_text(encoding="utf-8"))
    assert after["modifications"] == [proposition]
