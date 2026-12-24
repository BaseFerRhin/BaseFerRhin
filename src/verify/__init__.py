"""Cross-verification of stored site points against independent references."""

from .crosscheck import (
    OK_MAX_M,
    VERIFY_MAX_M,
    aggregate_verdict,
    haversine_m,
    normalize_name,
    verdict_for_distance,
)

__all__ = [
    "OK_MAX_M",
    "VERIFY_MAX_M",
    "aggregate_verdict",
    "haversine_m",
    "normalize_name",
    "verdict_for_distance",
]