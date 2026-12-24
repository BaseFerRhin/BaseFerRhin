"""geo.api.gouv.fr as an open geographic validation source.

The public API returns commune centroids (WGS84). We use it as an independent
open mirror to confirm that a site's commune is real and that the stored
coordinate is consistent with the commune centroid. Degrades gracefully when
the API is unreachable or the commune is unknown.
"""

from __future__ import annotations

import json
import logging
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Optional

from .crosscheck import haversine_m

logger = logging.getLogger(__name__)

API_URL = "https://geo.api.gouv.fr/communes"
CACHE_PATH = Path(__file__).resolve().parents[2] / "data" / "processed" / "geo_api_cache.json"


def load_geo_cache() -> dict[str, Any]:
    try:
        if CACHE_PATH.exists():
            return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        pass
    return {}


def save_geo_cache(cache: dict[str, Any]) -> None:
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")


def parse_commune(payload: list[dict[str, Any]]) -> Optional[dict[str, Any]]:
    """Extract {code, nom, lon, lat} from the first API hit, or None."""
    if not payload:
        return None
    hit = payload[0]
    centre = hit.get("centre") or {}
    coords = centre.get("coordinates") if isinstance(centre, dict) else None
    if not coords or len(coords) < 2:
        return None
    return {
        "code": hit.get("code"),
        "nom": hit.get("nom"),
        "lon": float(coords[0]),
        "lat": float(coords[1]),
    }


def fetch_commune(name: str, cache: dict[str, Any]) -> Optional[dict[str, Any]]:
    """Return the commune centroid from cache or the API; None on failure."""
    if not name:
        return None
    key = name.strip().lower()
    if key in cache:
        return cache[key] or None
    try:
        url = f"{API_URL}?{urllib.parse.urlencode({'nom': name, 'fields': 'code,nom,centre'})}"
        with urllib.request.urlopen(url, timeout=15) as resp:  # noqa: S310
            payload = json.loads(resp.read().decode("utf-8", errors="replace"))
        rec = parse_commune(payload)
    except Exception as exc:  # network/IO — degrade gracefully
        logger.warning("geo.api.gouv.fr indisponible pour %r: %s", name, exc)
        rec = None
    cache[key] = rec
    return rec


def build_geo_reference(site: dict[str, Any], cache: dict[str, Any]) -> Optional[dict[str, Any]]:
    """Reference comparing the stored point to its commune centroid (metres)."""
    commune = site.get("commune")
    lon, lat = site.get("longitude"), site.get("latitude")
    if not commune or lon is None or lat is None:
        return None
    rec = fetch_commune(commune, cache)
    if rec is None:
        return None
    dist = haversine_m(lon, lat, rec["lon"], rec["lat"])
    return {
        "kind": "geo",
        "label": f"{commune} (centroide {rec.get('code')})",
        "distance_m": round(dist, 1),
        "file": "geo.api.gouv.fr",
    }