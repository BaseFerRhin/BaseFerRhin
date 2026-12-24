"""Pure cross-check primitives: distances, thresholds, verdicts, normalization.

No network, no I/O — everything here is deterministic and unit-testable.
"""

from __future__ import annotations

import math
import unicodedata

# Distance thresholds (metres) — see docs/VALIDATION.md and design.md D1.
OK_MAX_M = 500.0
VERIFY_MAX_M = 2000.0

VERDICT_OK = "ok"
VERDICT_REVIEW = "à_vérifier"
VERDICT_INCOHERENT = "incohérent"
VERDICT_NO_GEO = "non_géolocalisé"
VERDICT_NOT_CROSSCHECKED = "non_recoupé"

_EARTH_RADIUS_M = 6_371_008.8


def haversine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    """Great-circle distance in metres between two WGS84 points."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
    )
    return 2 * _EARTH_RADIUS_M * math.asin(math.sqrt(a))


def verdict_for_distance(distance_m: float) -> str:
    """Map a single distance (metres) to a verdict."""
    if distance_m < OK_MAX_M:
        return VERDICT_OK
    if distance_m <= VERIFY_MAX_M:
        return VERDICT_REVIEW
    return VERDICT_INCOHERENT


def aggregate_verdict(distances_m: list[float]) -> str:
    """Aggregate several reference distances into one verdict.

    The closest confirming reference wins: any reference < 500 m makes the
    point ``ok``; otherwise the smallest distance decides between
    ``à_vérifier`` and ``incohérent``. An empty list means the site was not
    cross-checked at all.
    """
    if not distances_m:
        return VERDICT_NOT_CROSSCHECKED
    return verdict_for_distance(min(distances_m))


def normalize_name(name: str) -> str:
    """Lowercase, strip accents and punctuation — join key for fuzzy matching."""
    if not name:
        return ""
    decomposed = unicodedata.normalize("NFD", name)
    stripped = "".join(c for c in decomposed if unicodedata.category(c) != "Mn")
    lowered = stripped.lower()
    cleaned = "".join(c if c.isalnum() or c.isspace() else " " for c in lowered)
    return " ".join(cleaned.split())