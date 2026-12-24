"""Join local ArkeoGIS CSV exports with the stored sites.

The ArkeoGIS exports are EPSG:4326; distances to the stored WGS84 points are
computed with the haversine formula (equivalent to an L93 comparison at this
regional scale, no projection needed).
"""

from __future__ import annotations

import csv
import logging
from pathlib import Path
from typing import Any, Optional

from .crosscheck import haversine_m, normalize_name
from .metadata import extract_natures

logger = logging.getLogger(__name__)

# STATE_OF_KNOWLEDGE -> normalized method badge.
_STATE_METHOD = {
    "Fouillé": "fouille",
    "Sondé": "sondage",
    "Prospecté aérien": "prospection aérienne",
    "Littérature": "littérature",
    "Non renseigné": None,
}

ARKEOGIS_CSV_NAMES = (
    "20250806_ADAB2011_ArkeoGis.csv",
    "20250806_LoupBernard_ArkeoGis.csv",
)


def load_arkeogis_rows(paths: list[Path]) -> list[dict[str, Any]]:
    """Read the semicolon-separated ArkeoGIS exports into plain dicts."""
    rows: list[dict[str, Any]] = []
    for path in paths:
        if not path.exists():
            logger.warning("ArkeoGIS export introuvable: %s", path)
            continue
        with path.open(encoding="utf-8", newline="") as fh:
            reader = csv.DictReader(fh, delimiter=";")
            for row in reader:
                row["_file"] = path.name  # originating export file
                rows.append(row)
    logger.info("ArkeoGIS: %d lignes chargées", len(rows))
    return rows


def _row_coords(row: dict[str, Any]) -> Optional[tuple[float, float]]:
    try:
        return float(row["LONGITUDE"]), float(row["LATITUDE"])
    except (KeyError, TypeError, ValueError):
        return None


def _candidates(site: dict[str, Any], rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Rows whose normalized name or commune plausibly matches the site."""
    site_name = normalize_name(site.get("nom_site") or "")
    site_commune = normalize_name(site.get("commune") or "")
    out: list[dict[str, Any]] = []
    site_tokens = set(site_name.split()) if site_name else set()
    for row in rows:
        row_name = normalize_name(row.get("SITE_NAME") or "")
        row_city = normalize_name(row.get("MAIN_CITY_NAME") or "")
        if not site_tokens:
            continue
        # Whole-word (token) overlap, NOT raw substring: prevents homonym
        # false positives like "friesen" matching "friesenheim".
        if site_tokens & set(row_name.split()):
            out.append(row)
        elif site_commune and site_commune == row_city and len(site_name) > 3:
            out.append(row)
    return out


def arkeogis_metadata(row: dict[str, Any]) -> dict[str, Any]:
    """Deterministic metadata for an ArkeoGIS row (same shape as CAG notices).

    Values are copied/normalized from the export columns — nothing inferred:
    method from STATE_OF_KNOWLEDGE, natures from the CARAC_* labels,
    occupation dates from STARTING/ENDING_PERIOD.
    """
    carac = " ".join(
        str(row.get(key) or "")
        for key in ("CARAC_NAME", "CARAC_LVL1", "CARAC_LVL2", "CARAC_LVL3", "CARAC_LVL4")
    )
    start = str(row.get("STARTING_PERIOD") or "").strip()
    end = str(row.get("ENDING_PERIOD") or "").strip()
    occupation = f"{start} → {end}" if (start or end) else None
    return {
        "commune": row.get("MAIN_CITY_NAME") or None,
        "code": row.get("SITE_AKG_ID") or None,
        "natures": extract_natures(carac),
        "periods": [],
        "years": [],
        "authors": [],
        "method": _STATE_METHOD.get(row.get("STATE_OF_KNOWLEDGE") or ""),
        "occupation": occupation,
    }


def find_best_match(
    site: dict[str, Any], rows: list[dict[str, Any]]
) -> Optional[dict[str, Any]]:
    """Closest ArkeoGIS row to the stored point, or ``None``.

    Returns a dict with ``row`` and ``distance_m`` (haversine, WGS84).
    """
    lon, lat = site.get("longitude"), site.get("latitude")
    best: Optional[dict[str, Any]] = None
    if lon is None or lat is None:
        return None
    for row in _candidates(site, rows):
        coords = _row_coords(row)
        if coords is None:
            continue
        dist = haversine_m(lon, lat, coords[0], coords[1])
        if best is None or dist < best["distance_m"]:
            best = {"row": row, "distance_m": dist}
    return best