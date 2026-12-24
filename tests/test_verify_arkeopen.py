"""Unit tests for the ArkeOpen open-data validation source."""

from __future__ import annotations

from src.verify.arkeogis import find_best_match
from src.verify.arkeopen import (
    load_arkeopen,
    load_arkeopen_csv,
    normalize_arkeopen_row,
)


def test_normalize_row_aliases():
    row = {"site_name": "Achern", "commune": "Achern", "lon": "8.0", "lat": "48.6"}
    norm = normalize_arkeopen_row(row, "arkeopen")
    assert norm is not None
    assert norm["SITE_NAME"] == "Achern"
    assert norm["LONGITUDE"] == "8.0"
    assert norm["LATITUDE"] == "48.6"
    assert norm["_file"] == "arkeopen"


def test_normalize_row_missing_coords():
    assert normalize_arkeopen_row({"SITE_NAME": "X"}, "f") is None


def test_load_csv_semicolon():
    csv_text = "SITE_NAME;MAIN_CITY_NAME;LONGITUDE;LATITUDE\nAchern;Achern;8.0;48.6\n"
    rows = load_arkeopen_csv(csv_text, "arkeopen")
    assert len(rows) == 1
    assert rows[0]["SITE_NAME"] == "Achern"


def test_load_missing_source_returns_empty():
    assert load_arkeopen(None) == []
    assert load_arkeopen("/nonexistent/arkeopen.csv") == []


def test_find_best_match_with_arkeopen_rows():
    site = {"nom_site": "Achern", "commune": "Achern",
            "longitude": 8.0, "latitude": 48.6}
    rows = [{"SITE_NAME": "Achern", "MAIN_CITY_NAME": "Achern",
             "LONGITUDE": "8.0", "LATITUDE": "48.6", "_file": "arkeopen"}]
    best = find_best_match(site, rows)
    assert best is not None
    assert best["distance_m"] < 1.0