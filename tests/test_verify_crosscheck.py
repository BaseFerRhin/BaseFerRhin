"""Unit tests for the pure cross-check primitives (no network, no I/O)."""

from __future__ import annotations

from src.domain.models.raw_record import RawRecord
from src.verify.arkeogis import find_best_match
from src.verify.cag import notice_matches_site
from src.verify.crosscheck import (
    aggregate_verdict,
    haversine_m,
    normalize_name,
    verdict_for_distance,
)


def test_haversine_zero_distance():
    assert haversine_m(7.7, 48.25, 7.7, 48.25) == 0.0


def test_haversine_positive_distance():
    # ~ a few km apart, must be positive and finite
    d = haversine_m(7.7, 48.25, 7.8, 48.35)
    assert d > 1000 and d < 100_000


def test_verdict_thresholds():
    assert verdict_for_distance(100) == "ok"
    assert verdict_for_distance(500) == "à_vérifier"  # ok is strictly < 500
    assert verdict_for_distance(1000) == "à_vérifier"
    assert verdict_for_distance(2000) == "à_vérifier"
    assert verdict_for_distance(5000) == "incohérent"


def test_aggregate_verdict():
    assert aggregate_verdict([]) == "non_recoupé"
    assert aggregate_verdict([100, 5000]) == "ok"  # closest confirms
    assert aggregate_verdict([1000, 3000]) == "à_vérifier"
    assert aggregate_verdict([3000]) == "incohérent"


def test_normalize_name_strips_accents_and_case():
    assert normalize_name("Bâle") == "bale"
    assert normalize_name("Achern-Wagshurst") == "achern wagshurst"
    assert normalize_name("  Oberbrunnhurst, ") == "oberbrunnhurst"


def test_find_best_match_picks_closest():
    site = {"nom_site": "Achern", "commune": "Achern",
            "longitude": 8.00774, "latitude": 48.618576}
    rows = [
        {"SITE_NAME": "Achern-Wagshurst", "MAIN_CITY_NAME": "Achern",
         "LONGITUDE": "8.00774", "LATITUDE": "48.618576"},
        {"SITE_NAME": "FarAway", "MAIN_CITY_NAME": "Elsewhere",
         "LONGITUDE": "10.0", "LATITUDE": "50.0"},
    ]
    best = find_best_match(site, rows)
    assert best is not None
    assert best["row"]["SITE_NAME"] == "Achern-Wagshurst"
    assert best["distance_m"] < 1.0


def test_find_best_match_without_coords():
    site = {"nom_site": "X", "commune": "X", "longitude": None, "latitude": None}
    assert find_best_match(site, []) is None


def test_notice_matches_site():
    site = {"nom_site": "Achenheim", "commune": "Achenheim"}
    rec = RawRecord(
        commune="Achenheim",
        raw_text="habitat et nécropole du lieu-dit Achenheim centre",
        extra={"lieu_dit": "Achenheim centre"},
    )
    assert notice_matches_site(rec, site) is True


def test_notice_matches_site_wrong_commune():
    site = {"nom_site": "Achenheim", "commune": "Achenheim"}
    rec = RawRecord(commune="Ottmarsheim", raw_text="Achenheim", extra={})
    assert notice_matches_site(rec, site) is False