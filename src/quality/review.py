"""Build the unified review report + audit trail for the React UI.

Read-only: combines quality findings, applied rewrites and verification verdicts
into review items (with data sources and before/after lines) plus an audit trail
of modifications and open questions. Never modifies stored data.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any, Optional

# Verdicts that require human review (open questions).
OPEN_VERDICTS = {"à_vérifier", "incohérent", "non_géolocalisé"}

# Quality check -> review category.
CATEGORY_BY_CHECK = {
    "coordinate_bounds": "coordonnées",
    "missing_coordinates": "géolocalisation",
    "source_references": "référence",
    "period_vocabulary": "période",
}


def load_sites_index(csv_path: Path) -> dict[str, dict[str, Any]]:
    """Map site_id -> {nom_site, commune, x_l93, y_l93, source_references}."""
    index: dict[str, dict[str, Any]] = {}
    if not csv_path.exists():
        return index
    with csv_path.open(encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            sid = row.get("site_id")
            if not sid:
                continue
            index[sid] = {
                "nom_site": row.get("nom_site") or "",
                "commune": row.get("commune") or "",
                "x_l93": _float(row.get("x_l93")),
                "y_l93": _float(row.get("y_l93")),
                "source_references": row.get("source_references") or "",
            }
    return index


def _float(val: Optional[str]) -> Optional[float]:
    try:
        return float(val) if val not in (None, "") else None
    except ValueError:
        return None


def _coord_before(site: dict[str, Any]) -> Optional[str]:
    x, y = site.get("x_l93"), site.get("y_l93")
    if x is None or y is None:
        return None
    return f"x={x:.0f}, y={y:.0f}"


def _sources_from_references(references: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "kind": r.get("kind") or "référence",
            "label": r.get("label") or "",
            "distance_m": r.get("distance_m"),
            "text": r.get("text"),
            "geocoder": r.get("geocoder"),
            "precision": r.get("precision"),
            "file": r.get("file"),
            "nature": r.get("nature"),
            "datation": r.get("datation"),
            "metadata": r.get("metadata"),
        }
        for r in references
    ]


def _source_files(site: dict[str, Any]) -> list[str]:
    """Split the site's source_references into a list of file names/paths."""
    refs = site.get("source_references") or ""
    if not refs:
        return []
    out: list[str] = []
    for r in refs.replace("\n", ";").split(";"):
        r = r.strip()
        if r and r not in out:
            out.append(r)
    return out


def _sources_from_csv(site: dict[str, Any]) -> list[dict[str, Any]]:
    refs = site.get("source_references") or ""
    if not refs:
        return []
    return [
        {"kind": "source", "label": r.strip(), "distance_m": None}
        for r in refs.replace("\n", ";").split(";")
        if r.strip()
    ]


def build_review(
    quality: dict[str, Any],
    verification: dict[str, Any],
    sites_index: dict[str, dict[str, Any]],
    cag_items: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    """Combine quality + verification (+ CAG 67/1 sites) into review items + audit trail."""
    items: list[dict[str, Any]] = []
    modifications: list[dict[str, Any]] = []

    # Audit trail: applied deterministic corrections (source_references rewrites).
    for rw in quality.get("rewrites", []):
        modifications.append(
            {
                "action": "source_references",
                "site_id": rw.get("site_id"),
                "before": rw.get("old"),
                "after": rw.get("new"),
                "status": "resolved",
            }
        )

    # Open questions from verification verdicts.
    seen: set[tuple[str, str]] = set()
    for s in verification.get("sites", []):
        verdict = s.get("verdict")
        if verdict not in OPEN_VERDICTS:
            continue
        sid = s.get("site_id") or ""
        site = sites_index.get(sid, {})
        category = "géolocalisation" if verdict == "non_géolocalisé" else "coordonnées"
        items.append(
            {
                "site_id": sid,
                "nom_site": s.get("nom_site") or site.get("nom_site") or "",
                "commune": s.get("commune") or site.get("commune") or "",
                "category": category,
                "question": f"Vérification croisée : {verdict}"
                + (
                    f" (écart {s.get('distance_m'):.0f} m)"
                    if s.get("distance_m") is not None
                    else ""
                ),
                "sources": _sources_from_references(s.get("references", [])),
                "before": _coord_before(site),
                "after": None,
                "status": "open",
                "distance_m": s.get("distance_m"),
            }
        )
        seen.add((sid, category))

    # Open questions from quality findings (deduped against verification items).
    for f in quality.get("findings", []):
        category = CATEGORY_BY_CHECK.get(f.get("check") or "")
        if not category:
            continue
        sid = f.get("site_id") or ""
        if (sid, category) in seen:
            continue
        site = sites_index.get(sid, {})
        items.append(
            {
                "site_id": sid,
                "nom_site": site.get("nom_site") or "",
                "commune": site.get("commune") or "",
                "category": category,
                "question": f.get("message") or "",
                "sources": _sources_from_csv(site),
                "before": _coord_before(site),
                "after": None,
                "status": "open",
                "distance_m": None,
            }
        )
        seen.add((sid, category))

    # Attach the originating source files (Excel/CSV/doc) to each item.
    for i in items:
        i["source_files"] = _source_files(sites_index.get(i["site_id"], {}))

    cag_items = cag_items or []
    items.extend(cag_items)
    cag_counts: dict[str, int] = {}
    for i in cag_items:
        cag_counts[i["category"]] = cag_counts.get(i["category"], 0) + 1

    # Doublons probables d'abord : ce sont les décisions qui changent les comptes.
    items.sort(key=lambda i: (i["category"] != "doublon", i["site_id"], i["category"]))
    modifications.sort(key=lambda m: (m["site_id"] or "", m["before"] or ""))

    verdict_counts: dict[str, int] = {}
    for s in verification.get("sites", []):
        verdict_counts[s.get("verdict") or "?"] = (
            verdict_counts.get(s.get("verdict") or "?", 0) + 1
        )

    return {
        "summary": {
            "total_sites": verification.get("total_sites", 0) + len(cag_items),
            "open_questions": len(items),
            "modifications": len(modifications),
            "verdicts": verdict_counts,
            "cag67": cag_counts,
        },
        "items": items,
        "modifications": modifications,
        "questions": [i for i in items if i["status"] == "open"],
    }


def _human_proposals(trail_path: Path) -> list[dict[str, Any]]:
    """Propositions saisies dans l'application, à conserver lors d'une régénération."""
    if not trail_path.exists():
        return []
    trail = json.loads(trail_path.read_text(encoding="utf-8"))
    return [m for m in trail.get("modifications", []) if m.get("status") == "proposée"]


def write_review_reports(review: dict[str, Any], output_dir: Path) -> tuple[Path, Path]:
    """Write review_report.json and audit_trail.json (deterministic)."""
    output_dir.mkdir(parents=True, exist_ok=True)
    review_path = output_dir / "review_report.json"
    trail_path = output_dir / "audit_trail.json"

    review_path.write_text(
        json.dumps(review, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    trail = {
        "modifications": review["modifications"] + _human_proposals(trail_path),
        "questions": review["questions"],
    }
    trail_path.write_text(
        json.dumps(trail, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return review_path, trail_path