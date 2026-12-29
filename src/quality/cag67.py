"""Questions de revue pour les sites issus de la CAG 67/1 (Bas-Rhin).

Une question par site CAG présent dans l'application, avec le texte intégral de
la notice, les lignes rapprochées des autres fichiers (``cag_matches``) et les
sites déjà présents dans la même commune. Lecture seule : aucun doublon n'est
fusionné ici, la décision revient au relecteur.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any, Optional

CAG_FILE = "RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf"
CATEGORY_DUPLICATE = "doublon"
CATEGORY_NOTICE = "notice CAG"

QUESTIONS = {
    "DOUBLON_PROBABLE": "Doublon probable : même lieu-dit et période ou type compatible dans un autre fichier. "
    "Est-ce le même site ?",
    "MEME_LIEU_DIT": "Même lieu-dit dans un autre fichier, période différente ou inconnue. "
    "Est-ce le même site ?",
}
QUESTION_NOTICE = "Notice CAG 67/1 à relire : type, période et localisation sont-ils conformes au texte ?"


def _distance(a: dict[str, Any], b: dict[str, Any]) -> Optional[float]:
    coords = (a["x_l93"], a["y_l93"], b["x_l93"], b["y_l93"])
    if any(c is None for c in coords):
        return None
    return round(math.hypot(coords[0] - coords[2], coords[1] - coords[3]), 1)


def _source(kind: str, label: str, **extra: Any) -> dict[str, Any]:
    keys = ("distance_m", "text", "geocoder", "precision", "file", "nature", "datation", "metadata")
    return {"kind": kind, "label": label, **{k: extra.get(k) for k in keys}}


def build_cag67_items(db_path: Path) -> list[dict[str, Any]]:
    """Construit une question ouverte par site CAG 67/1 (liste vide sans tables CAG)."""
    import duckdb

    con = duckdb.connect(str(db_path), read_only=True)
    try:
        tables = {r[0] for r in con.execute(
            "SELECT table_name FROM information_schema.tables").fetchall()}
        if not {"sites", "phases", "cag_sites", "cag_matches"} <= tables:
            return []

        def rows(sql: str) -> list[dict[str, Any]]:
            cur = con.execute(sql)
            cols = [d[0] for d in cur.description]
            return [dict(zip(cols, r)) for r in cur.fetchall()]

        sites = rows("SELECT site_id, nom_site, commune, type_site, x_l93, y_l93"
                     " FROM sites ORDER BY site_id")
        notices = {r["site_id"]: r for r in rows(
            "SELECT site_id, cag_id, text, page_start, statut_doublon, confiance,"
            " precision_loc, date_debut_fouille FROM cag_sites")}
        phases: dict[str, list[str]] = {}
        for r in rows("SELECT DISTINCT site_id, periode FROM phases"
                      " WHERE periode IS NOT NULL ORDER BY site_id, periode"):
            phases.setdefault(r["site_id"], []).append(r["periode"])
        matches: dict[str, list[dict[str, Any]]] = {}
        for r in rows("SELECT DISTINCT site_id, file, row, lieu_dit, periode, type, matched_on"
                      " FROM cag_matches ORDER BY site_id, file, TRY_CAST(row AS INTEGER), row, matched_on"):
            matches.setdefault(r["site_id"], []).append(r)
    finally:
        con.close()

    # Sites déjà présents avant l'ajout de la CAG, par commune (casse ignorée).
    existing: dict[str, list[dict[str, Any]]] = {}
    for s in sites:
        if s["site_id"] not in notices and s["commune"]:
            existing.setdefault(s["commune"].strip().casefold(), []).append(s)

    items = []
    for s in sites:
        notice = notices.get(s["site_id"])
        if notice is None:
            continue
        status = notice["statut_doublon"]
        year = notice["date_debut_fouille"]
        periods = phases.get(s["site_id"], [])
        sources = [_source(
            "cag67",
            f"{notice['cag_id']}, p. {notice['page_start']}",
            text=notice["text"],
            precision=notice["precision_loc"],
            file=CAG_FILE,
            nature=s["type_site"],
            datation=" / ".join(periods) or None,
            metadata={
                "commune": s["commune"],
                "code": notice["cag_id"],
                "natures": [s["type_site"]] if s["type_site"] else [],
                "periods": periods,
                "years": [str(year)] if year else [],
                "authors": [],
                "method": None,
                "occupation": None,
            },
        )]
        for m in matches.get(s["site_id"], []):
            sources.append(_source(
                "rapprochement",
                f"{m['file']}, ligne {m['row']} — {m['lieu_dit'] or m['matched_on']}",
                file=m["file"], nature=m["type"], datation=m["periode"],
            ))
        for e in existing.get((s["commune"] or "").strip().casefold(), []):
            sources.append(_source(
                "base",
                f"{e['site_id']} — {e['nom_site']}",
                distance_m=_distance(s, e),
                file="sites.duckdb",
                nature=e["type_site"],
                datation=" / ".join(phases.get(e["site_id"], [])) or None,
            ))
        items.append({
            "site_id": s["site_id"],
            "nom_site": s["nom_site"] or "",
            "commune": s["commune"] or "",
            "category": CATEGORY_DUPLICATE if status in QUESTIONS else CATEGORY_NOTICE,
            "question": f"{QUESTIONS.get(status, QUESTION_NOTICE)}"
                        f" (confiance de l'extraction : {notice['confiance']})",
            "sources": sources,
            "before": None,
            "after": None,
            "status": "open",
            "distance_m": None,
            "source_files": [CAG_FILE],
        })
    return items
