"""ArkeOpen (arkeopen.org) as an open validation source.

ArkeOpen distributes ArkeoGIS open data as an interoperable CSV export. This
module loads such a CSV (local path or URL) into the same row schema as the
local ArkeoGIS exports (``SITE_NAME``/``MAIN_CITY_NAME``/``LONGITUDE``/
``LATITUDE``) so the existing join/haversine logic can be reused. It degrades
gracefully when the data is absent or unreachable.
"""

from __future__ import annotations

import csv
import io
import logging
import os
from pathlib import Path
from typing import Any, Optional
from urllib.request import urlopen

logger = logging.getLogger(__name__)

# Column aliases tolerated in an ArkeOpen/ArkeoGIS CSV export.
_NAME_KEYS = ("SITE_NAME", "site_name", "NAME", "nom")
_CITY_KEYS = ("MAIN_CITY_NAME", "main_city_name", "CITY", "commune")
_LON_KEYS = ("LONGITUDE", "longitude", "LON", "lon")
_LAT_KEYS = ("LATITUDE", "latitude", "LAT", "lat")


def _pick(row: dict, keys: tuple[str, ...]) -> Optional[str]:
    for k in keys:
        v = row.get(k)
        if v not in (None, ""):
            return v
    return None


def normalize_arkeopen_row(row: dict, file_label: str) -> Optional[dict[str, Any]]:
    """Map an arbitrary CSV row into the ArkeoGIS row schema, or None."""
    name = _pick(row, _NAME_KEYS)
    lon = _pick(row, _LON_KEYS)
    lat = _pick(row, _LAT_KEYS)
    if not name or lon is None or lat is None:
        return None
    try:
        float(lon), float(lat)
    except ValueError:
        return None
    return {
        "SITE_NAME": name,
        "MAIN_CITY_NAME": _pick(row, _CITY_KEYS) or "",
        "LONGITUDE": str(lon),
        "LATITUDE": str(lat),
        "_file": file_label,
    }


def load_arkeopen_csv(text: str, file_label: str) -> list[dict[str, Any]]:
    """Parse an ArkeOpen CSV string into normalized rows."""
    reader = csv.DictReader(io.StringIO(text), delimiter=";")
    rows: list[dict[str, Any]] = []
    for raw in reader:
        norm = normalize_arkeopen_row(raw, file_label)
        if norm is not None:
            rows.append(norm)
    return rows


def load_arkeopen(source: Optional[str]) -> list[dict[str, Any]]:
    """Load ArkeOpen rows from a path or URL; [] when absent/unreachable."""
    if not source:
        return []
    p = Path(source)
    try:
        if p.exists():
            text = p.read_text(encoding="utf-8", errors="replace")
            label = p.name
        elif source.startswith(("http://", "https://")):
            with urlopen(source, timeout=20) as resp:  # noqa: S310
                text = resp.read().decode("utf-8", errors="replace")
            label = "arkeopen"
        else:
            logger.warning("ArkeOpen source introuvable: %s", source)
            return []
    except Exception as exc:  # network/IO — degrade gracefully
        logger.warning("ArkeOpen indisponible: %s", exc)
        return []
    rows = load_arkeopen_csv(text, label)
    logger.info("ArkeOpen: %d lignes chargées", len(rows))
    return rows


def arkeopen_source_from_env(project_root: Path) -> Optional[str]:
    """Resolve the ArkeOpen source: env var, else a local drop-in CSV."""
    env = os.environ.get("ARKEOPEN_CSV")
    if env:
        return env
    default = project_root / "RawData" / "GrosFichiers - Béhague" / "arkeopen.csv"
    return str(default) if default.exists() else None