"""Serialise the verification result to deterministic JSON + Markdown reports."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .crosscheck import (
    VERDICT_INCOHERENT,
    VERDICT_NO_GEO,
    VERDICT_NOT_CROSSCHECKED,
    VERDICT_OK,
    VERDICT_REVIEW,
)

_VERDICT_ORDER = [
    VERDICT_OK,
    VERDICT_REVIEW,
    VERDICT_INCOHERENT,
    VERDICT_NO_GEO,
    VERDICT_NOT_CROSSCHECKED,
]


def write_reports(result: dict[str, Any], output_dir: Path) -> tuple[Path, Path]:
    """Write verification_report.json and verification_report.md (deterministic)."""
    output_dir.mkdir(parents=True, exist_ok=True)
    json_path = output_dir / "verification_report.json"
    md_path = output_dir / "verification_report.md"

    sites = sorted(result["sites"], key=lambda s: s["site_id"])
    payload = {**result, "sites": sites}
    json_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=False),
        encoding="utf-8",
    )

    counts: dict[str, int] = {v: 0 for v in _VERDICT_ORDER}
    for s in sites:
        counts[s["verdict"]] = counts.get(s["verdict"], 0) + 1

    lines: list[str] = ["# Rapport de vérification croisée des points", ""]
    lines.append(f"Total sites : {len(sites)}")
    lines.append("")
    lines.append("| Verdict | Nombre |")
    lines.append("|---|---|")
    for v in _VERDICT_ORDER:
        lines.append(f"| {v} | {counts.get(v, 0)} |")
    lines.append("")
    lines.append("## Sites à reviewer")
    lines.append("")
    lines.append("| Site | Commune | Verdict | Distance (m) | Références |")
    lines.append("|---|---|---|---|---|")
    for s in sites:
        if s["verdict"] in (VERDICT_OK,):
            continue
        dist = s.get("distance_m")
        dist_s = f"{dist:.0f}" if dist is not None else "—"
        refs = ", ".join(r["kind"] for r in s.get("references", [])) or "—"
        lines.append(
            f"| {s['nom_site']} | {s.get('commune') or '—'} | {s['verdict']} "
            f"| {dist_s} | {refs} |"
        )
    lines.append("")
    md_path.write_text("\n".join(lines), encoding="utf-8")
    return json_path, md_path