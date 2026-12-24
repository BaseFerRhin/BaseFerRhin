"""Unit tests for the geo.api.gouv.fr geographic validation source (no network)."""

from __future__ import annotations

from src.verify import geo_api
from src.verify.geo_api import build_geo_reference, parse_commune


def test_parse_commune_centroid():
    payload = [{"code": "67001", "nom": "Achenheim",
                "centre": {"type": "Point", "coordinates": [7.6291, 48.5818]}}]
    rec = parse_commune(payload)
    assert rec is not None
    assert rec["code"] == "67001"
    assert rec["lon"] == 7.6291
    assert rec["lat"] == 48.5818


def test_parse_commune_empty():
    assert parse_commune([]) is None
    assert parse_commune([{"code": "x"}]) is None


def test_build_geo_reference_from_cache():
    cache = {"achenheim": {"code": "67001", "nom": "Achenheim",
                           "lon": 7.6291, "lat": 48.5818}}
    site = {"commune": "Achenheim", "longitude": 7.6291, "latitude": 48.5818}
    ref = build_geo_reference(site, cache)
    assert ref is not None
    assert ref["kind"] == "geo"
    assert ref["file"] == "geo.api.gouv.fr"
    assert ref["distance_m"] < 1.0


def test_build_geo_reference_missing_commune():
    ref = build_geo_reference({"commune": "", "longitude": 7.6, "latitude": 48.5}, {})
    assert ref is None