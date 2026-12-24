"""Unit tests for the CAG 67 (Bas-Rhin) OCR notice parser."""

from __future__ import annotations

from pathlib import Path

from src.verify.arkeogis import arkeogis_metadata
from src.verify.cag import extract_cag67_notices

_OCR_PAGES = {
    1: (
        "CAG 67/1\n"
        "\n"
        "001 - Testville (100 ha : alt. de 50 à 60 m)\n"
        "\n"
        "La commune est située dans la plaine.\n"
        "\n"
        "1* (001) Au lieu-dit Kastenwald, M. Jehl et Ch. Bonnet ont fouillé\n"
        "en 1965 un ter-\n"
        "tre hallstattien (Hallstatt C).\n"
        "\n"
        "154\n"
        "\n"
        "2* (002) Dans le village, du mobilier gallo-romain.\n"
        "\n"
        "(003) Dans les environs de Testville, un bas-relief romain.\n"
    ),
    2: (
        "CAG 67/1\n"
        "\n"
        "Index des communes\n"
        "\n"
        "001 - Testville (F 6)\n"
        "002 - Autreville (G 7)\n"
    ),
}


def _make_cache(tmp_path: Path) -> Path:
    root = tmp_path
    cache = root / "data" / "processed" / "cag67_ocr"
    cache.mkdir(parents=True)
    for num, content in _OCR_PAGES.items():
        (cache / f"page_{num:04d}.txt").write_text(content, encoding="utf-8")
    return root


def test_extract_cag67_parses_paragraphs(tmp_path):
    root = _make_cache(tmp_path)
    records = extract_cag67_notices(root)
    # Index section is cut away: the 3 body paragraphs remain.
    assert len(records) == 3
    assert records[0].commune == "Testville"
    assert records[0].extra["lieu_dit"] == "Kastenwald"
    assert records[0].extra["notice_code"] == "001"
    # OCR hyphenation is rejoined ("ter-" + "tre" -> "tertre").
    assert "tertre hallstattien" in records[0].extra["full_text"]
    # Page header and page number artifacts are stripped.
    assert "CAG 67/1" not in records[0].extra["full_text"]
    assert "154" not in records[0].extra["full_text"]
    # Metadata is attached (nature + period).
    assert records[0].type_mention
    assert "Hallstatt" in (records[0].periode_mention or "")


def test_extract_cag67_bare_marker_and_lowercase_period(tmp_path):
    root = _make_cache(tmp_path)
    records = extract_cag67_notices(root)
    bare = records[2]
    # "(003)" bare format: no paragraph number, code captured.
    assert bare.extra["notice_code"] == "003"
    assert bare.extra["para_num"] is None
    assert bare.commune == "Testville"
    # Lowercase "romain" is still detected (case-insensitive periods).
    assert "Gallic/Romain" in (bare.periode_mention or "")


def test_extract_cag67_no_lieu_dit(tmp_path):
    root = _make_cache(tmp_path)
    records = extract_cag67_notices(root)
    assert records[1].extra["lieu_dit"] is None
    assert records[1].commune == "Testville"


def test_extract_cag67_missing_cache(tmp_path):
    assert extract_cag67_notices(tmp_path) == []


def test_arkeogis_metadata_mapping():
    row = {
        "SITE_AKG_ID": "25820",
        "MAIN_CITY_NAME": "Aalen-Unterkochen",
        "STATE_OF_KNOWLEDGE": "Sondé",
        "CARAC_NAME": "Oppidum",
        "CARAC_LVL1": "Enceinte",
        "STARTING_PERIOD": "-620",
        "ENDING_PERIOD": "-531",
    }
    meta = arkeogis_metadata(row)
    assert meta["method"] == "sondage"
    assert "oppidum" in meta["natures"]
    assert meta["occupation"] == "-620 → -531"
    assert meta["commune"] == "Aalen-Unterkochen"
    assert meta["code"] == "25820"
