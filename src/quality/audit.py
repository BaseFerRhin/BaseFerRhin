"""Core audit logic: detection of quality findings in exported site data.

Reads ``sites.csv`` (denormalized, one row per site-phase pair, all sites)
and ``sites.geojson`` (geolocated sites only). Produces an :class:`AuditResult`
with findings, statistics and (optionally, with ``fix=True``) the journal of
safe corrections applied to ``source_references``.

No value is ever invented: corrections only rewrite or flag.
"""

from __future__ import annotations

import csv
import json
import logging
import shutil
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

from src.domain.models.enums import Periode

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parents[2]

# Lambert-93 bounds for metropolitan France (same as the Site model)
_X_L93_MIN, _X_L93_MAX = 100_000.0, 1_200_000.0
_Y_L93_MIN, _Y_L93_MAX = 6_000_000.0, 7_200_000.0

# Geographic scope of the inventory (Lambert-93). Broader than the strict
# Upper Rhine valley bbox of ``src.domain.validators.coherence_geo`` because
# the ingested sources span Alsace, Lorraine (source "Als-Lor"), all of
# Bade-Wurtemberg (up to Lake Constance) and the Basel canton. Coordinates
# outside this box are suspicious, not necessarily wrong.
STUDY_AREA_BBOX = {
    "x_min": 850_000.0,
    "x_max": 1_200_000.0,
    "y_min": 6_650_000.0,
    "y_max": 6_950_000.0,
}

# Controlled vocabulary for the `periode` field (Periode enum values)
KNOWN_PERIODS: frozenset[str] = frozenset(p.value for p in Periode)

_SEVERITY_ORDER = {"error": 0, "warning": 1, "info": 2}


@dataclass
class Finding:
    """A single quality finding attached to a site (or to the dataset)."""

    check: str
    severity: str  # "error" | "warning" | "info"
    site_id: Optional[str]
    message: str
    details: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "check": self.check,
            "severity": self.severity,
            "site_id": self.site_id,
            "message": self.message,
            "details": self.details,
        }


@dataclass
class AuditResult:
    """Outcome of a full audit run."""

    findings: list[Finding] = field(default_factory=list)
    stats: dict[str, Any] = field(default_factory=dict)
    rewrites: list[dict[str, Any]] = field(default_factory=list)
    fixed: bool = False

    @property
    def has_errors(self) -> bool:
        return any(f.severity == "error" for f in self.findings)


def _parse_csv(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        raise FileNotFoundError(f"Fichier de données manquant: {path}")
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def _parse_geojson(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        raise FileNotFoundError(f"Fichier de données manquant: {path}")
    data = json.loads(path.read_text(encoding="utf-8"))
    features = data.get("features", [])
    return [feat.get("properties", {}) for feat in features]


def _parse_coord(value: str) -> Optional[float]:
    value = (value or "").strip()
    if not value:
        return None
    try:
        return float(value)
    except ValueError:
        return None


def _build_sites(csv_rows: list[dict[str, str]]) -> dict[str, dict[str, Any]]:
    """Group denormalized CSV rows by site_id (first row wins for site fields)."""
    sites: dict[str, dict[str, Any]] = {}
    for row in csv_rows:
        site_id = row.get("site_id", "").strip()
        if not site_id or site_id in sites:
            continue
        sites[site_id] = {
            "site_id": site_id,
            "nom_site": row.get("nom_site", ""),
            "commune": row.get("commune", ""),
            "pays": row.get("pays", ""),
            "type_site": row.get("type_site", ""),
            "x_l93": _parse_coord(row.get("x_l93", "")),
            "y_l93": _parse_coord(row.get("y_l93", "")),
        }
    return sites


def _build_phases(csv_rows: list[dict[str, str]]) -> list[dict[str, str]]:
    """Phase rows = rows carrying a non-empty phase_id."""
    return [row for row in csv_rows if row.get("phase_id", "").strip()]


def _relativize_ref(ref: str, root: Path) -> Optional[str]:
    """Return the project-relative form of an absolute path, or None if not
    safely relativizable (absolute path outside the project root)."""
    ref = ref.strip()
    if not ref:
        return None
    root_str = str(root)
    if ref.startswith(root_str):
        rel = ref[len(root_str):].lstrip("/\\").replace("\\", "/")
        return rel if rel else None
    if ref.startswith("/") or (len(ref) > 1 and ref[1] == ":"):
        return None  # absolute but outside the project: keep + flag
    return None  # already relative or empty: nothing to do


def _clean_source_references(
    csv_rows: list[dict[str, str]], root: Path
) -> tuple[list[dict[str, str]], list[dict[str, Any]]]:
    """Rewrite absolute ``source_references`` to project-relative paths.

    Returns (new_rows, rewrites). Rows are copied, never mutated in place.
    """
    new_rows: list[dict[str, str]] = []
    rewrites: list[dict[str, Any]] = []
    for row in csv_rows:
        refs_raw = row.get("source_references", "")
        if not refs_raw.strip():
            new_rows.append(row)
            continue
        parts = refs_raw.split(";")
        new_parts: list[str] = []
        changed = False
        for part in parts:
            stripped = part.strip()
            rel = _relativize_ref(stripped, root)
            if rel is not None and rel != stripped:
                new_parts.append(rel)
                rewrites.append(
                    {
                        "site_id": row.get("site_id", ""),
                        "old": stripped,
                        "new": rel,
                    }
                )
                changed = True
            else:
                new_parts.append(stripped)
        new_row = dict(row)
        if changed:
            new_row["source_references"] = ";".join(new_parts)
        new_rows.append(new_row)
    return new_rows, rewrites


def _write_csv(rows: list[dict[str, str]], path: Path) -> None:
    if not rows:
        return
    fieldnames = list(rows[0].keys())
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    with tmp_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)
    tmp_path.replace(path)


def audit_sites(
    csv_path: Path,
    geojson_path: Path,
    fix: bool = False,
    project_root: Optional[Path] = None,
) -> AuditResult:
    """Audit exported site data. Raises ``FileNotFoundError`` on missing input.

    With ``fix=True``, applies safe corrections (source_references cleanup)
    to ``csv_path`` in place, after backing it up to ``sites.csv.bak``
    (backup preserved once, never overwritten).
    """
    root = project_root or PROJECT_ROOT
    csv_rows = _parse_csv(csv_path)
    geo_features = _parse_geojson(geojson_path)

    sites = _build_sites(csv_rows)
    phases = _build_phases(csv_rows)
    geo_by_id = {f.get("site_id"): f for f in geo_features if f.get("site_id")}

    findings: list[Finding] = []
    stats: dict[str, Any] = {}
    rewrites: list[dict[str, Any]] = []

    # -- 1. Missing coordinates: flag "non géolocalisé" --------------------
    no_coord = [s for s in sites.values() if s["x_l93"] is None or s["y_l93"] is None]
    for s in sorted(no_coord, key=lambda s: s["site_id"]):
        findings.append(
            Finding(
                check="missing_coordinates",
                severity="warning",
                site_id=s["site_id"],
                message=f"non géolocalisé: {s['nom_site']}",
                details={"commune": s["commune"], "pays": s["pays"]},
            )
        )
    stats["missing_coordinates"] = {
        "count": len(no_coord),
        "site_ids": sorted(s["site_id"] for s in no_coord),
    }

    # -- 2. Coordinate bounds (Lambert-93 + study area) --------------------
    out_of_bounds: list[Finding] = []
    for s in sorted(sites.values(), key=lambda s: s["site_id"]):
        x, y = s["x_l93"], s["y_l93"]
        if x is None or y is None:
            continue
        if not (_X_L93_MIN <= x <= _X_L93_MAX and _Y_L93_MIN <= y <= _Y_L93_MAX):
            out_of_bounds.append(
                Finding(
                    check="coordinate_bounds",
                    severity="error",
                    site_id=s["site_id"],
                    message=(
                        f"coordonnées hors zone: x_l93={x:.0f}, y_l93={y:.0f} "
                        f"hors bornes Lambert-93 ({_X_L93_MIN:.0f}–{_X_L93_MAX:.0f} / "
                        f"{_Y_L93_MIN:.0f}–{_Y_L93_MAX:.0f})"
                    ),
                    details={"x_l93": x, "y_l93": y, "bounds": "lambert93_france"},
                )
            )
        elif not (
            STUDY_AREA_BBOX["x_min"] <= x <= STUDY_AREA_BBOX["x_max"]
            and STUDY_AREA_BBOX["y_min"] <= y <= STUDY_AREA_BBOX["y_max"]
        ):
            out_of_bounds.append(
                Finding(
                    check="coordinate_bounds",
                    severity="warning",
                    site_id=s["site_id"],
                    message=(
                        f"coordonnées hors zone d'étude: x_l93={x:.0f}, y_l93={y:.0f} "
                        f"hors bbox zone d'étude"
                    ),
                    details={"x_l93": x, "y_l93": y, "bounds": "study_area"},
                )
            )
    findings.extend(out_of_bounds)
    stats["coordinate_bounds"] = {"count": len(out_of_bounds)}

    # -- 3. Missing datation (phases) ---------------------------------------
    datation_missing = [
        p for p in phases
        if not (p.get("datation_debut", "") or "").strip()
        or not (p.get("datation_fin", "") or "").strip()
    ]
    stats["missing_datation"] = {
        "phases": len(datation_missing),
        "total_phases": len(phases),
        "rate": round(len(datation_missing) / len(phases), 4) if phases else 0.0,
    }

    # -- 4. Missing sous_periode (phases) -----------------------------------
    sous_periode_missing = [
        p for p in phases if not (p.get("sous_periode", "") or "").strip()
    ]
    stats["missing_sous_periode"] = {
        "phases": len(sous_periode_missing),
        "total_phases": len(phases),
        "rate": round(len(sous_periode_missing) / len(phases), 4) if phases else 0.0,
    }

    # -- 5. Missing description (geojson, geolocated sites only) ------------
    desc_missing = [
        f for f in geo_features
        if not (f.get("description") or "").strip()
    ]
    stats["missing_description"] = {
        "count": len(desc_missing),
        "coverage": "geojson (sites géolocalisés uniquement)",
        "total_geojson": len(geo_features),
    }

    # -- 6. Source references: detect absolute paths, optionally clean ------
    abs_ref_rows = [
        r for r in csv_rows
        if any(
            part.strip().startswith("/")
            for part in r.get("source_references", "").split(";")
            if part.strip()
        )
    ]
    stats["source_references"] = {
        "rows_with_absolute": len(abs_ref_rows),
        "rewritten": 0,
    }
    if fix and abs_ref_rows:
        new_rows, rewrites = _clean_source_references(csv_rows, root)
        if rewrites:
            _backup_once(csv_path)
            _write_csv(new_rows, csv_path)
            logger.info("nettoyage source_references: %d réécritures", len(rewrites))
        stats["source_references"]["rewritten"] = len(rewrites)

    # -- 7. Period vocabulary ------------------------------------------------
    period_findings: list[Finding] = []
    seen_values: set[str] = set()
    for p in phases:
        value = (p.get("periode", "") or "").strip()
        if value and value not in KNOWN_PERIODS and value not in seen_values:
            seen_values.add(value)
            period_findings.append(
                Finding(
                    check="period_vocabulary",
                    severity="warning",
                    site_id=p.get("site_id"),
                    message=f"période hors vocabulaire contrôlé: '{value}'",
                    details={"value": value, "expected": sorted(KNOWN_PERIODS)},
                )
            )
    for f in geo_features:
        periodes_raw = (f.get("periodes", "") or "").strip()
        if not periodes_raw:
            continue
        for token in periodes_raw.split(","):
            value = token.strip()
            if value and value not in KNOWN_PERIODS and value not in seen_values:
                seen_values.add(value)
                period_findings.append(
                    Finding(
                        check="period_vocabulary",
                        severity="warning",
                        site_id=f.get("site_id"),
                        message=f"période hors vocabulaire contrôlé: '{value}'",
                        details={"value": value, "expected": sorted(KNOWN_PERIODS)},
                    )
                )
    findings.extend(period_findings)
    stats["period_vocabulary"] = {"count": len(period_findings)}

    # -- deterministic ordering ---------------------------------------------
    findings.sort(
        key=lambda f: (
            _SEVERITY_ORDER.get(f.severity, 9),
            f.check,
            f.site_id or "",
            f.message,
        )
    )
    rewrites.sort(key=lambda r: (r.get("site_id", ""), r.get("old", "")))

    stats["summary"] = {
        "total_sites": len(sites),
        "total_phase_rows": len(phases),
        "geolocalised_sites": len(sites) - len(no_coord),
        "geojson_features": len(geo_features),
    }

    return AuditResult(
        findings=findings,
        stats=stats,
        rewrites=rewrites,
        fixed=fix and bool(rewrites),
    )


def _backup_once(csv_path: Path) -> None:
    """Back up sites.csv to sites.csv.bak once (true original preserved)."""
    bak = csv_path.with_suffix(csv_path.suffix + ".bak")
    if not bak.exists():
        shutil.copy2(csv_path, bak)
        logger.info("sauvegarde originale: %s", bak)