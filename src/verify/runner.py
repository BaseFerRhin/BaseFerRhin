"""Orchestration of the cross-verification run (shared by both CLIs)."""

from __future__ import annotations

import logging
import math
from pathlib import Path
from typing import Any, Optional

from .arkeogis import (
    ARKEOGIS_CSV_NAMES,
    arkeogis_metadata,
    find_best_match,
    load_arkeogis_rows,
)
from .arkeopen import arkeopen_source_from_env, load_arkeopen
from . import geo_api
from .metadata import enrich_notice
from .cag import (
    cag67_page_count,
    extract_cag67_notices,
    extract_cag68_notices,
    notice_matches_site,
    ocr_cag67,
    rawdata_dir,
)
from .crosscheck import VERDICT_NO_GEO, aggregate_verdict, normalize_name
from .report import write_reports

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "data" / "output"
DEFAULT_DB = PROJECT_ROOT / "src" / "keplergl" / "data" / "sites.duckdb"
GEOCODE_CACHE = PROJECT_ROOT / "data" / "processed" / "geocoding_cache.json"

logger = logging.getLogger(__name__)


def load_sites(db_path: Path) -> list[dict[str, Any]]:
    import duckdb

    if not db_path.exists():
        raise FileNotFoundError(f"Base DuckDB introuvable: {db_path}")
    con = duckdb.connect(str(db_path), read_only=True)
    try:
        rows = con.execute(
            "SELECT site_id, nom_site, commune, pays, x_l93, y_l93, "
            "latitude, longitude FROM sites"
        ).fetchall()
    finally:
        con.close()
    cols = [
        "site_id", "nom_site", "commune", "pays",
        "x_l93", "y_l93", "latitude", "longitude",
    ]
    return [dict(zip(cols, r)) for r in rows]


def _l93_distance(x1: float, y1: float, x2: float, y2: float) -> float:
    return math.hypot(x1 - x2, y1 - y2)


def _cag_reference(
    site: dict[str, Any],
    record: Any,
    kind: str,
    file_label: str,
    geocoder: Any,
) -> Optional[tuple[dict[str, Any], float]]:
    """Geocode one CAG notice against a site; return (reference, distance)."""
    query = record.extra.get("lieu_dit") or site.get("nom_site")
    geo = geocoder.geocode(record.commune or "", query, site.get("pays") or "FR")
    if geo is None:
        return None
    dist = _l93_distance(site["x_l93"], site["y_l93"], geo.x_l93, geo.y_l93)
    return (
        {
            "kind": kind,
            "label": query,
            "distance_m": round(dist, 1),
            "text": record.extra.get("full_text"),
            "geocoder": geo.source_api,
            "precision": geo.precision,
            "file": file_label,
            "nature": record.type_mention,
            "datation": record.periode_mention,
            "metadata": enrich_notice(
                record.extra.get("full_text") or "",
                record.commune,
                query,
            ),
        },
        dist,
    )


def run_verification(
    output_dir: Path = DEFAULT_OUTPUT_DIR,
    db_path: Optional[Path] = None,
    skip_geocode: bool = False,
    ocr_cag67_flag: bool = False,
) -> dict[str, Any]:
    """Cross-check all stored sites and write the verification reports."""
    db_path = db_path or DEFAULT_DB
    sites = load_sites(db_path)

    raw = rawdata_dir(PROJECT_ROOT)
    arkeogis_rows = load_arkeogis_rows([raw / n for n in ARKEOGIS_CSV_NAMES])
    arkeopen_rows = load_arkeopen(arkeopen_source_from_env(PROJECT_ROOT))
    cag68_notices = extract_cag68_notices(PROJECT_ROOT)
    geo_cache = geo_api.load_geo_cache()

    geocoder = None
    if not skip_geocode:
        from src.infrastructure.geocoding.multi_geocoder import MultiGeocoder

        geocoder = MultiGeocoder(cache_path=GEOCODE_CACHE)

    if ocr_cag67_flag:
        pdf = raw / "CAG Bas-Rhin.pdf"
        logger.info(
            "OCR CAG 67 (%d pages, cache reprenable)…", cag67_page_count(pdf)
        )
        ocr_cag67(pdf, PROJECT_ROOT / "data" / "processed" / "cag67_ocr")

    # CAG 67 (Bas-Rhin) notices, grouped by commune for fast lookup: stored
    # sites mostly carry the commune name, so the commune is the match signal.
    cag67_notices = extract_cag67_notices(PROJECT_ROOT)
    cag67_by_commune: dict[str, list[Any]] = {}
    for record in cag67_notices:
        cag67_by_commune.setdefault(
            normalize_name(record.commune or ""), []
        ).append(record)

    results: list[dict[str, Any]] = []
    geo_available = False
    for site in sites:
        references: list[dict[str, Any]] = []
        distances: list[float] = []
        has_geo = site.get("x_l93") is not None and site.get("y_l93") is not None

        if has_geo:
            best = find_best_match(site, arkeogis_rows)
            if best is not None:
                references.append(
                    {
                        "kind": "arkeogis",
                        "label": best["row"].get("SITE_NAME"),
                        "distance_m": round(best["distance_m"], 1),
                        "file": best["row"].get("_file"),
                        "metadata": arkeogis_metadata(best["row"]),
                    }
                )
                distances.append(best["distance_m"])

            best_ao = find_best_match(site, arkeopen_rows)
            if best_ao is not None:
                references.append(
                    {
                        "kind": "arkeopen",
                        "label": best_ao["row"].get("SITE_NAME"),
                        "distance_m": round(best_ao["distance_m"], 1),
                        "file": best_ao["row"].get("_file"),
                    }
                )
                distances.append(best_ao["distance_m"])

            geo_ref = geo_api.build_geo_reference(site, geo_cache)
            if geo_ref is not None:
                references.append(geo_ref)
                distances.append(geo_ref["distance_m"])
                geo_available = True

            if geocoder is not None:
                for record in cag68_notices:
                    if not notice_matches_site(record, site):
                        continue
                    out = _cag_reference(
                        site, record, "cag68", "cag_68_texte.doc", geocoder
                    )
                    if out is not None:
                        references.append(out[0])
                        distances.append(out[1])

                for record in cag67_by_commune.get(
                    normalize_name(site.get("commune") or ""), []
                ):
                    out = _cag_reference(
                        site, record, "cag67", "CAG Bas-Rhin.pdf (OCR)", geocoder
                    )
                    if out is not None:
                        references.append(out[0])
                        distances.append(out[1])

        verdict = VERDICT_NO_GEO if not has_geo else aggregate_verdict(distances)
        results.append(
            {
                "site_id": site["site_id"],
                "nom_site": site["nom_site"],
                "commune": site.get("commune"),
                "pays": site.get("pays"),
                "verdict": verdict,
                "distance_m": round(min(distances), 1) if distances else None,
                "references": references,
            }
        )

    result = {
        "total_sites": len(results),
        "sites": results,
        "references_available": {
            "arkeogis": bool(arkeogis_rows),
            "arkeopen": bool(arkeopen_rows),
            "cag67": bool(cag67_notices),
            "cag68": bool(cag68_notices),
            "geo": geo_available,
            "geocoder": geocoder is not None,
        },
    }
    geo_api.save_geo_cache(geo_cache)
    write_reports(result, output_dir)
    return result