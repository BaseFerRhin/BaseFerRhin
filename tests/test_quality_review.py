"""Unit tests for the unified review report + audit trail builder."""

from __future__ import annotations

import json

from src.quality.review import build_review, load_sites_index, write_review_reports


def _quality():
    return {
        "rewrites": [
            {"site_id": "S1", "old": "/abs/RawData/a.csv", "new": "RawData/a.csv"},
        ],
        "findings": [
            {
                "check": "coordinate_bounds",
                "site_id": "S2",
                "message": "coordonnées hors zone d'étude",
            },
        ],
    }


def _verification():
    return {
        "total_sites": 2,
        "sites": [
            {
                "site_id": "S1",
                "nom_site": "Site Un",
                "commune": "Achenheim",
                "verdict": "incohérent",
                "distance_m": 4570.1,
                "references": [{"kind": "arkeogis", "label": "X", "distance_m": 4570.1}],
            },
            {"site_id": "S3", "nom_site": "Site Trois", "verdict": "non_géolocalisé"},
        ],
    }


def _index():
    return {
        "S1": {"nom_site": "Site Un", "commune": "Achenheim", "x_l93": 1041127.0,
               "y_l93": 6841078.0, "source_references": "RawData/a.csv"},
        "S2": {"nom_site": "Site Deux", "commune": "Ostheim", "x_l93": 355581.0,
               "y_l93": 6692055.0, "source_references": ""},
    }


def test_build_review_items_and_modifications():
    review = build_review(_quality(), _verification(), _index())
    # S1 verification (incohérent) + S3 (non_géolocalisé) + S2 (coord finding) = 3 open
    assert review["summary"]["open_questions"] == 3
    assert len(review["modifications"]) == 1
    mod = review["modifications"][0]
    assert mod["before"] == "/abs/RawData/a.csv"
    assert mod["after"] == "RawData/a.csv"
    assert mod["status"] == "resolved"


def test_review_item_before_after_and_sources():
    review = build_review(_quality(), _verification(), _index())
    s1 = next(i for i in review["items"] if i["site_id"] == "S1")
    assert s1["status"] == "open"
    assert s1["after"] is None
    assert s1["before"] == "x=1041127, y=6841078"
    assert s1["sources"][0]["kind"] == "arkeogis"


def test_review_dedupes_quality_and_verification():
    # S1 appears in verification only; S2 in findings only -> no duplicate keys
    review = build_review(_quality(), _verification(), _index())
    keys = [(i["site_id"], i["category"]) for i in review["items"]]
    assert len(keys) == len(set(keys))


def test_write_review_reports_deterministic(tmp_path):
    review = build_review(_quality(), _verification(), _index())
    p1, t1 = write_review_reports(review, tmp_path)
    b1 = p1.read_bytes(), t1.read_bytes()
    p2, t2 = write_review_reports(build_review(_quality(), _verification(), _index()), tmp_path)
    assert (p2.read_bytes(), t2.read_bytes()) == b1
    trail = json.loads(t1.read_text(encoding="utf-8"))
    assert set(trail.keys()) == {"modifications", "questions"}


def test_load_sites_index_missing(tmp_path):
    assert load_sites_index(tmp_path / "nope.csv") == {}