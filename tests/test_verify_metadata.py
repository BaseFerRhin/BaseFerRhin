"""Unit tests for the deterministic CAG metadata enricher."""

from __future__ import annotations

from src.verify.metadata import enrich_notice

_TEXT = (
    "Dans la forêt du Kastenwald, M. Jehl et Ch. Bonnet ont fouillé en 1965 un "
    "tumulus. Cette sépulture date du Hallstatt C. Musée d'Unterlinden, Colmar : "
    "M. Jehl, Ch. Bonnet, 1966a ; - Ch. Bonnet, 1974-1975, p. 153."
)


def test_enrich_extracts_core_fields():
    meta = enrich_notice(_TEXT, "Wolfgantzen", "001 AH")
    assert meta["commune"] == "Wolfgantzen"
    assert meta["code"] == "001 AH"
    assert "tumulus" in meta["natures"]
    assert "Hallstatt" in meta["periods"]
    assert "1965" in meta["years"]
    assert "1966a" in meta["years"]
    assert meta["method"] == "fouille"
    assert "Jehl" in meta["authors"]
    assert "Bonnet" in meta["authors"]


def test_enrich_method_sondage():
    meta = enrich_notice("un site découvert lors de sondages systématiques.")
    assert meta["method"] == "sondage"


def test_enrich_empty_text():
    meta = enrich_notice("")
    assert meta["natures"] == []
    assert meta["periods"] == []
    assert meta["years"] == []
    assert meta["authors"] == []
    assert meta["method"] is None