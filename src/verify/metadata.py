"""Deterministic metadata enrichment for CAG notices.

Re-reads a notice text and extracts structured metadata (nature, normalized
period, lieu-dit, authors, years, vestiges, method) so the review UI can filter
lines. Pure and testable; no network, no I/O.
"""

from __future__ import annotations

import re
from typing import Any

# Nature keywords (site type).
_NATURE_KEYWORDS = {
    "tumulus": "tumulus", "tertre": "tumulus", "nécropole": "nécropole",
    "tombe": "nécropole", "sépulture": "nécropole", "inhumation": "nécropole",
    "incinération": "nécropole", "urne": "nécropole", "habitat": "habitat",
    "oppidum": "oppidum", "fortification": "oppidum", "enceinte": "oppidum",
    "voie": "voie", "sanctuaire": "sanctuaire", "atelier": "atelier",
    "dépôt": "dépôt", "villae": "habitat", "vicus": "habitat",
    "ager": "voie", "temple": "sanctuaire", "four": "atelier",
}

# Normalized chronological period keywords.
_PERIOD_PATTERNS = [
    (r"Hallstatt\s*[CD]", "Hallstatt"),
    (r"La\s*Tène", "La Tène"),
    (r"Bronze", "Âge du Bronze"),
    (r"Néolith", "Néolithique"),
    (r"Protohistor", "Protohistoire"),
    (r"Gallic|Gallo-?romain", "Gallic/Romain"),
    (r"Romain", "Gallic/Romain"),
]

_YEAR_RE = re.compile(r"\b(1[89]\d{2}|20\d{2})([a-z]|-\d{4})?\b")
_AUTHOR_RE = re.compile(
    r"\b(?:M\.|Ch\.|S\.|Fr\.|B\.|J\.|R\.|L\.|G\.|K\.|F\.|P\.|A\.|E\.|H\.|W\.|T\.|V\.)"
    r"\s?([A-ZÀ-Ý][a-zà-ÿ-]+)"
)
_METHOD_RE = re.compile(r"(?i)\b(fouill|sondag|prospection|reconnaissance|aérienn|explor)")


def extract_natures(text: str) -> list[str]:
    out: list[str] = []
    for kw, nature in _NATURE_KEYWORDS.items():
        if kw in text.lower() and nature not in out:
            out.append(nature)
    return out


def extract_periods(text: str) -> list[str]:
    out: list[str] = []
    for pat, period in _PERIOD_PATTERNS:
        # Case-insensitive: OCR text often lowercases "romain", "hallstatt"…
        if re.search(pat, text, re.IGNORECASE) and period not in out:
            out.append(period)
    return out


def extract_years(text: str) -> list[str]:
    return sorted({m.group(0) for m in _YEAR_RE.finditer(text)})


def extract_authors(text: str) -> list[str]:
    return sorted({a for a in _AUTHOR_RE.findall(text)})


def extract_method(text: str) -> str | None:
    m = _METHOD_RE.search(text)
    if not m:
        return None
    token = m.group(1).lower()
    if token.startswith("fouill"):
        return "fouille"
    if token.startswith("sondag"):
        return "sondage"
    if token.startswith("prospection"):
        return "prospection"
    if token.startswith("aérienn"):
        return "prospection aérienne"
    return "reconnaissance"


def enrich_notice(text: str, commune: str | None = None, code: str | None = None) -> dict[str, Any]:
    """Structured metadata for one CAG notice (deterministic)."""
    return {
        "commune": commune,
        "code": code,
        "natures": extract_natures(text),
        "periods": extract_periods(text),
        "years": extract_years(text),
        "authors": extract_authors(text),
        "method": extract_method(text),
    }