"""Tests for the data quality audit module (src/quality)."""

from __future__ import annotations

import csv
import json
from pathlib import Path

import pytest

from src.quality.audit import audit_sites
from src.quality.report import build_report_dict, render_markdown, write_reports

CSV_FIELDS = [
    "site_id",
    "nom_site",
    "commune",
    "pays",
    "type_site",
    "x_l93",
    "y_l93",
    "phase_id",
    "periode",
    "sous_periode",
    "datation_debut",
    "datation_fin",
    "sources_count",
    "source_references",
]


def _row(**overrides) -> dict:
    base = {
        "site_id": "SITE-1",
        "nom_site": "Oppidum test",
        "commune": "Testville",
        "pays": "FR",
        "type_site": "oppidum",
        "x_l93": "1000000",
        "y_l93": "6800000",
        "phase_id": "SITE-1-PH1",
        "periode": "Hallstatt",
        "sous_periode": "Ha D1",
        "datation_debut": "-500",
        "datation_fin": "-450",
        "sources_count": "1",
        "source_references": "data/sources/golden_sites.csv",
    }
    base.update(overrides)
    return base


def _write_csv(path: Path, rows: list[dict]) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=CSV_FIELDS)
        w.writeheader()
        w.writerows(rows)


def _write_geojson(path: Path, features: list[dict]) -> None:
    doc = {"type": "FeatureCollection", "features": features}
    path.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")


def _feature(site_id: str, **props) -> dict:
    properties = {"site_id": site_id}
    properties.update(props)
    return {"type": "Feature", "properties": properties, "geometry": None}


@pytest.fixture
def data_dir(tmp_path: Path) -> Path:
    return tmp_path


def test_missing_input_raises(tmp_path: Path):
    with pytest.raises(FileNotFoundError):
        audit_sites(tmp_path / "nope.csv", tmp_path / "nope.geojson")


def test_missing_coordinates_flagged(data_dir: Path):
    _write_csv(data_dir / "sites.csv", [_row(x_l93="", y_l93="")])
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    assert result.stats["missing_coordinates"]["count"] == 1
    assert any(f.check == "missing_coordinates" for f in result.findings)
    assert any("non géolocalisé" in f.message for f in result.findings)


def test_coordinate_out_of_france_bounds_is_error(data_dir: Path):
    # x well outside metropolitan France Lambert-93 bounds
    _write_csv(data_dir / "sites.csv", [_row(x_l93="50000", y_l93="6800000")])
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    coord_findings = [f for f in result.findings if f.check == "coordinate_bounds"]
    assert len(coord_findings) == 1
    assert coord_findings[0].severity == "error"


def test_coordinate_outside_study_area_is_warning(data_dir: Path):
    # inside France bounds but outside the study-area bbox
    _write_csv(data_dir / "sites.csv", [_row(x_l93="400000", y_l93="6800000")])
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    coord_findings = [f for f in result.findings if f.check == "coordinate_bounds"]
    assert len(coord_findings) == 1
    assert coord_findings[0].severity == "warning"


def test_coordinate_within_study_area_ok(data_dir: Path):
    _write_csv(data_dir / "sites.csv", [_row(x_l93="1000000", y_l93="6800000")])
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    assert result.stats["coordinate_bounds"]["count"] == 0


def test_missing_datation_rate(data_dir: Path):
    rows = [
        _row(phase_id="P1", datation_debut="", datation_fin=""),
        _row(phase_id="P2", datation_debut="-500", datation_fin="-450"),
    ]
    _write_csv(data_dir / "sites.csv", rows)
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    assert result.stats["missing_datation"]["phases"] == 1
    assert result.stats["missing_datation"]["total_phases"] == 2
    assert result.stats["missing_datation"]["rate"] == 0.5


def test_missing_sous_periode_rate(data_dir: Path):
    rows = [
        _row(phase_id="P1", sous_periode=""),
        _row(phase_id="P2", sous_periode="Ha D1"),
    ]
    _write_csv(data_dir / "sites.csv", rows)
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    assert result.stats["missing_sous_periode"]["phases"] == 1
    assert result.stats["missing_sous_periode"]["rate"] == 0.5


def test_missing_description_counted(data_dir: Path):
    _write_csv(data_dir / "sites.csv", [_row()])
    _write_geojson(
        data_dir / "sites.geojson",
        [_feature("SITE-1", description=None), _feature("SITE-2", description="ok")],
    )
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    assert result.stats["missing_description"]["count"] == 1


def test_source_references_detected_not_modified_without_fix(data_dir: Path):
    abs_ref = str(data_dir / "RawData" / "file.csv")
    _write_csv(data_dir / "sites.csv", [_row(source_references=abs_ref)])
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson", fix=False)
    assert result.stats["source_references"]["rows_with_absolute"] == 1
    assert result.rewrites == []
    # file untouched
    content = (data_dir / "sites.csv").read_text(encoding="utf-8-sig")
    assert abs_ref in content


def test_source_references_cleaned_with_fix(data_dir: Path):
    abs_ref = str(data_dir / "RawData" / "file.csv")
    _write_csv(data_dir / "sites.csv", [_row(source_references=abs_ref)])
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(
        data_dir / "sites.csv",
        data_dir / "sites.geojson",
        fix=True,
        project_root=data_dir,
    )
    assert result.stats["source_references"]["rewritten"] == 1
    assert result.rewrites[0]["new"] == "RawData/file.csv"
    # backup created, original preserved
    assert (data_dir / "sites.csv.bak").exists()
    assert abs_ref in (data_dir / "sites.csv.bak").read_text(encoding="utf-8-sig")
    # cleaned file has relative path
    content = (data_dir / "sites.csv").read_text(encoding="utf-8-sig")
    assert "RawData/file.csv" in content
    assert abs_ref not in content


def test_source_references_outside_project_kept(data_dir: Path):
    outside = "/some/other/abs/path.csv"
    _write_csv(data_dir / "sites.csv", [_row(source_references=outside)])
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(
        data_dir / "sites.csv",
        data_dir / "sites.geojson",
        fix=True,
        project_root=data_dir,
    )
    # not relativizable -> kept, not rewritten
    assert result.stats["source_references"]["rewritten"] == 0
    content = (data_dir / "sites.csv").read_text(encoding="utf-8-sig")
    assert outside in content


def test_period_vocabulary_flagged(data_dir: Path):
    _write_csv(data_dir / "sites.csv", [_row(periode="Bronze final")])
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    period_findings = [f for f in result.findings if f.check == "period_vocabulary"]
    assert len(period_findings) == 1
    assert period_findings[0].details["value"] == "Bronze final"


def test_period_geojson_tokens_checked(data_dir: Path):
    _write_csv(data_dir / "sites.csv", [_row()])
    _write_geojson(
        data_dir / "sites.geojson",
        [_feature("SITE-1", periodes="Hallstatt, Néolithique")],
    )
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    period_findings = [f for f in result.findings if f.check == "period_vocabulary"]
    assert len(period_findings) == 1
    assert period_findings[0].details["value"] == "Néolithique"


def test_known_periods_not_flagged(data_dir: Path):
    _write_csv(
        data_dir / "sites.csv",
        [
            _row(periode="Hallstatt"),
            _row(phase_id="P2", periode="La Tène"),
            _row(phase_id="P3", periode="indéterminé"),
        ],
    )
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    assert result.stats["period_vocabulary"]["count"] == 0


def test_no_data_fabrication(data_dir: Path):
    # datation stays empty after audit (never imputed)
    _write_csv(data_dir / "sites.csv", [_row(datation_debut="", datation_fin="")])
    _write_geojson(data_dir / "sites.geojson", [])
    audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson", fix=True)
    rows = list(csv.DictReader((data_dir / "sites.csv").open(encoding="utf-8-sig")))
    assert rows[0]["datation_debut"] == ""
    assert rows[0]["datation_fin"] == ""


def test_report_idempotence(data_dir: Path):
    _write_csv(data_dir / "sites.csv", [_row(), _row(phase_id="P2", sous_periode="")])
    _write_geojson(data_dir / "sites.geojson", [_feature("SITE-1", description=None)])
    csv_path = data_dir / "sites.csv"
    geo_path = data_dir / "sites.geojson"

    r1 = audit_sites(csv_path, geo_path)
    j1, m1 = write_reports(r1, data_dir)
    text1_j = j1.read_text(encoding="utf-8")
    text1_m = m1.read_text(encoding="utf-8")

    r2 = audit_sites(csv_path, geo_path)
    j2, m2 = write_reports(r2, data_dir)

    assert j1.read_text(encoding="utf-8") == text1_j
    assert j2.read_text(encoding="utf-8") == text1_j
    assert m2.read_text(encoding="utf-8") == text1_m


def test_report_dict_and_markdown_shape(data_dir: Path):
    _write_csv(data_dir / "sites.csv", [_row()])
    _write_geojson(data_dir / "sites.geojson", [])
    result = audit_sites(data_dir / "sites.csv", data_dir / "sites.geojson")
    report = build_report_dict(result)
    assert "summary" in report
    assert "checks" in report
    assert "findings" in report
    md = render_markdown(result)
    assert "Rapport de qualité" in md
    json_path, md_path = write_reports(result, data_dir)
    assert json_path.exists() and md_path.exists()
    assert json.loads(json_path.read_text(encoding="utf-8"))["summary"]["total_sites"] == 1