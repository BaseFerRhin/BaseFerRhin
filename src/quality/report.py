"""Deterministic quality report generation (JSON + Markdown).

Reports contain no wall-clock timestamp so that two runs on unchanged data
produce byte-identical output (idempotence).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .audit import AuditResult

_SEVERITY_LABEL = {"error": "ERREUR", "warning": "AVERT", "info": "INFO"}


def build_report_dict(result: AuditResult) -> dict[str, Any]:
    """Machine-readable report structure (ordered, deterministic)."""
    return {
        "fixed": result.fixed,
        "summary": result.stats.get("summary", {}),
        "checks": {
            "missing_coordinates": result.stats.get("missing_coordinates", {}),
            "coordinate_bounds": result.stats.get("coordinate_bounds", {}),
            "missing_datation": result.stats.get("missing_datation", {}),
            "missing_sous_periode": result.stats.get("missing_sous_periode", {}),
            "missing_description": result.stats.get("missing_description", {}),
            "source_references": result.stats.get("source_references", {}),
            "period_vocabulary": result.stats.get("period_vocabulary", {}),
        },
        "findings": [f.to_dict() for f in result.findings],
        "rewrites": result.rewrites,
    }


def render_markdown(result: AuditResult) -> str:
    """Human-readable Markdown summary."""
    s = result.stats
    summary = s.get("summary", {})
    lines: list[str] = []
    lines.append("# Rapport de qualité des données — BaseFerRhin")
    lines.append("")
    lines.append(
        f"- **Sites** : {summary.get('total_sites', '?')} "
        f"(géolocalisés : {summary.get('geolocalised_sites', '?')})"
    )
    lines.append(
        f"- **Phases (lignes CSV dénormalisées)** : {summary.get('total_phase_rows', '?')}"
    )
    lines.append(
        f"- **Entités GeoJSON** : {summary.get('geojson_features', '?')}"
    )
    lines.append("")

    lines.append("## Valeurs manquantes")
    lines.append("")
    mc = s.get("missing_coordinates", {})
    lines.append(f"- Sites **non géolocalisés** : {mc.get('count', 0)}")
    md = s.get("missing_datation", {})
    lines.append(
        f"- Phases sans **datation** : {md.get('phases', 0)}/{md.get('total_phases', 0)} "
        f"({md.get('rate', 0) * 100:.1f} %)"
    )
    sp = s.get("missing_sous_periode", {})
    lines.append(
        f"- Phases sans **sous-période** : {sp.get('phases', 0)}/{sp.get('total_phases', 0)} "
        f"({sp.get('rate', 0) * 100:.1f} %)"
    )
    ds = s.get("missing_description", {})
    lines.append(
        f"- Sites sans **description** (GeoJSON) : {ds.get('count', 0)}/{ds.get('total_geojson', 0)}"
    )
    lines.append("")

    lines.append("## Coordonnées")
    lines.append("")
    cb = s.get("coordinate_bounds", {})
    lines.append(f"- Coordonnées **hors zone** : {cb.get('count', 0)}")
    lines.append("")

    lines.append("## Références de sources")
    lines.append("")
    sr = s.get("source_references", {})
    lines.append(f"- Lignes avec **chemin absolu** : {sr.get('rows_with_absolute', 0)}")
    if result.fixed:
        lines.append(f"- Réécritures appliquées (**--fix**) : {sr.get('rewritten', 0)}")
    else:
        lines.append("- Corrections : non appliquées (relancer avec `--fix`)")
    lines.append("")

    lines.append("## Vocabulaire des périodes")
    lines.append("")
    pv = s.get("period_vocabulary", {})
    lines.append(f"- Valeurs **hors vocabulaire contrôlé** : {pv.get('count', 0)}")
    lines.append("")

    if result.findings:
        lines.append("## Relevés détaillés")
        lines.append("")
        lines.append("| Sévérité | Contrôle | Site | Message |")
        lines.append("|---|---|---|---|")
        for f in result.findings:
            site = f.site_id or "—"
            lines.append(
                f"| {_SEVERITY_LABEL.get(f.severity, f.severity)} "
                f"| {f.check} | {site} | {f.message} |"
            )
        lines.append("")

    if result.rewrites:
        lines.append("## Journal des réécritures (source_references)")
        lines.append("")
        lines.append("| Site | Avant | Après |")
        lines.append("|---|---|---|")
        for r in result.rewrites:
            lines.append(f"| {r.get('site_id', '—')} | `{r.get('old', '')}` | `{r.get('new', '')}` |")
        lines.append("")

    lines.append("---")
    lines.append(
        "_Généré par `python -m src.quality` — aucune donnée inventée : "
        "seules réécritures sûres et signalements._"
    )
    lines.append("")
    return "\n".join(lines)


def write_reports(result: AuditResult, output_dir: Path) -> tuple[Path, Path]:
    """Write ``quality_report.json`` and ``quality_report.md``. Deterministic."""
    output_dir.mkdir(parents=True, exist_ok=True)
    json_path = output_dir / "quality_report.json"
    md_path = output_dir / "quality_report.md"

    report = build_report_dict(result)
    json_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    md_path.write_text(render_markdown(result), encoding="utf-8")
    return json_path, md_path