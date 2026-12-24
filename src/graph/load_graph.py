"""Charge le graphe BaseFerRhin dans l'instance Neo4j dédiée (data/neo4j).

Sources :
- DuckDB `src/keplergl/data/sites.duckdb` (tables sites, phases, sources) ;
- `data/output/verification_report.json` (503 sites, références + métadonnées CAG/ArkeoGIS).

Le chargement est idempotent : tout se fait par MERGE sur l'identifiant métier, donc
relancer `graph.py load` ne crée pas de doublons. Aucune donnée n'est inventée : seules
des valeurs présentes dans les fichiers source sont écrites.
"""
from __future__ import annotations

import json
from pathlib import Path

import duckdb

from . import neo4j_local as N

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DB_PATH = PROJECT_ROOT / "src" / "keplergl" / "data" / "sites.duckdb"
REPORT_PATH = PROJECT_ROOT / "data" / "output" / "verification_report.json"

# Types de vocabulaire dérivés des métadonnées des références.
VOCAB = ("nature", "period", "author", "method", "year", "occupation")


def _rows(con, sql: str) -> list[dict]:
    cur = con.execute(sql)
    cols = [d[0] for d in cur.description]
    out = []
    for row in cur.fetchall():
        d = {}
        for c, v in zip(cols, row):
            if hasattr(v, "isoformat"):
                v = v.isoformat()
            d[c] = v
        out.append(d)
    return out


def _chunked(seq, size):
    for i in range(0, len(seq), size):
        yield seq[i : i + size]


def _run(statement: str, rows: list[dict], chunk: int, label: str) -> int:
    """Exécute une requête UNWIND par lot ; renvoie le nombre de lignes traitées."""
    n = 0
    for batch in _chunked(rows, chunk):
        N.query(statement, {"rows": batch})
        n += len(batch)
    print(f"  {label}: {n} lignes")
    return n


def build_sites() -> list[dict]:
    con = duckdb.connect(str(DB_PATH), read_only=True)
    try:
        sites = _rows(
            con,
            """
            SELECT site_id, nom_site, variantes_nom, pays, region_admin, commune,
                   x_l93, y_l93, latitude, longitude, precision_loc, type_site,
                   description, surface_m2, altitude_m, statut_fouille, commentaire_qual
            FROM sites
            """,
        )
    finally:
        con.close()
    report = json.loads(REPORT_PATH.read_text(encoding="utf-8"))
    verdict = {s["site_id"]: s for s in report["sites"]}
    out = []
    for s in sites:
        v = verdict.get(s["site_id"], {})
        s["verdict"] = v.get("verdict")
        s["distance_m"] = v.get("distance_m")
        out.append(s)
    return out


def build_phases_sources() -> tuple[list[dict], list[dict]]:
    con = duckdb.connect(str(DB_PATH), read_only=True)
    try:
        phases = _rows(
            con,
            """
            SELECT phase_id, site_id, periode, sous_periode,
                   datation_debut, datation_fin, methode_datation
            FROM phases
            """,
        )
        sources = _rows(
            con,
            """
            SELECT source_id, site_id, reference, type_source, url, ark_gallica,
                   page_gallica, niveau_confiance, confiance_ocr
            FROM sources
            """,
        )
    finally:
        con.close()
    return phases, sources


def build_refs() -> tuple[list[dict], dict]:
    """Construit les nœuds Ref et les listes de vocabulaire à partir du rapport."""
    report = json.loads(REPORT_PATH.read_text(encoding="utf-8"))
    ref_rows: list[dict] = []
    vocab: dict[str, list[dict]] = {k: [] for k in VOCAB}
    for s in report["sites"]:
        site_id = s["site_id"]
        for i, r in enumerate(s.get("references", [])):
            ref_id = f"{site_id}::{r['kind']}::{i}"
            ref_rows.append(
                {
                    "ref_id": ref_id,
                    "site_id": site_id,
                    "kind": r.get("kind"),
                    "label": r.get("label"),
                    "file": r.get("file"),
                    "distance_m": r.get("distance_m"),
                    "text": r.get("text"),
                }
            )
            m = r.get("metadata") or {}
            if m.get("code"):
                ref_rows[-1]["code"] = m["code"]
            if m.get("commune"):
                ref_rows[-1]["commune"] = m["commune"]
            for nat in m.get("natures") or []:
                vocab["nature"].append({"ref_id": ref_id, "name": nat})
            for per in m.get("periods") or []:
                vocab["period"].append({"ref_id": ref_id, "name": per})
            for aut in m.get("authors") or []:
                vocab["author"].append({"ref_id": ref_id, "name": aut})
            if m.get("method"):
                vocab["method"].append({"ref_id": ref_id, "name": m["method"]})
            for y in m.get("years") or []:
                vocab["year"].append({"ref_id": ref_id, "label": str(y)})
            if m.get("occupation"):
                vocab["occupation"].append({"ref_id": ref_id, "value": str(m["occupation"])})
    return ref_rows, vocab


SITE_CYPHER = """
UNWIND $rows AS r
MERGE (s:Site {site_id: r.site_id})
SET s.nom_site = r.nom_site, s.pays = r.pays, s.region_admin = r.region_admin,
    s.commune = r.commune, s.x = r.x_l93, s.y = r.y_l93,
    s.latitude = r.latitude, s.longitude = r.longitude,
    s.precision_loc = r.precision_loc, s.type_site = r.type_site,
    s.description = r.description, s.surface_m2 = r.surface_m2,
    s.altitude_m = r.altitude_m, s.statut_fouille = r.statut_fouille,
    s.commentaire_qual = r.commentaire_qual, s.verdict = r.verdict,
    s.distance_m = r.distance_m, s.variantes_nom = r.variantes_nom
"""

# « WITH » est requis entre un SET et un MATCH ; le nœud référence est nommé
# distinctement de la ligne UNWIND (r) pour ne pas la masquer.
PHASE_CYPHER = """
UNWIND $rows AS r
MERGE (p:Phase {phase_id: r.phase_id})
SET p.periode = r.periode, p.sous_periode = r.sous_periode,
    p.datation_debut = r.datation_debut, p.datation_fin = r.datation_fin,
    p.methode_datation = r.methode_datation
WITH r, p
MATCH (s:Site {site_id: r.site_id})
MERGE (s)-[:HAS_PHASE]->(p)
"""

SOURCE_CYPHER = """
UNWIND $rows AS r
MERGE (n:Source {source_id: r.source_id})
SET n.reference = r.reference, n.type_source = r.type_source, n.url = r.url,
    n.ark_gallica = r.ark_gallica, n.page_gallica = r.page_gallica,
    n.niveau_confiance = r.niveau_confiance, n.confiance_ocr = r.confiance_ocr
WITH r, n
MATCH (s:Site {site_id: r.site_id})
MERGE (s)-[:HAS_SOURCE]->(n)
"""

REF_CYPHER = """
UNWIND $rows AS r
MERGE (ref:Ref {ref_id: r.ref_id})
SET ref.kind = r.kind, ref.label = r.label, ref.file = r.file,
    ref.distance_m = r.distance_m, ref.text = r.text,
    ref.code = r.code, ref.commune = r.commune
WITH r, ref
MATCH (s:Site {site_id: r.site_id})
MERGE (s)-[:HAS_REF]->(ref)
"""

# Vocabulaires rattachés à une référence : tout en MERGE (le nœud Ref existe déjà),
# donc aucun MATCH — pas de contrainte « WITH entre SET et MATCH ».
VOCAB_CYPHER = {
    "nature": """
        UNWIND $rows AS r
        MERGE (ref:Ref {ref_id: r.ref_id})
        MERGE (n:Nature {name: r.name})
        MERGE (ref)-[:NATURE]->(n)
    """,
    "period": """
        UNWIND $rows AS r
        MERGE (ref:Ref {ref_id: r.ref_id})
        MERGE (p:Period {name: r.name})
        MERGE (ref)-[:PERIOD]->(p)
    """,
    "author": """
        UNWIND $rows AS r
        MERGE (ref:Ref {ref_id: r.ref_id})
        MERGE (a:Author {name: r.name})
        MERGE (ref)-[:AUTHOR]->(a)
    """,
    "method": """
        UNWIND $rows AS r
        MERGE (ref:Ref {ref_id: r.ref_id})
        MERGE (m:Method {name: r.name})
        MERGE (ref)-[:METHOD]->(m)
    """,
    "year": """
        UNWIND $rows AS r
        MERGE (ref:Ref {ref_id: r.ref_id})
        MERGE (y:Year {label: r.label})
        MERGE (ref)-[:YEAR]->(y)
    """,
    "occupation": """
        UNWIND $rows AS r
        MERGE (ref:Ref {ref_id: r.ref_id})
        MERGE (o:Occupation {value: r.value})
        MERGE (ref)-[:OCCUPATION]->(o)
    """,
}


def load() -> dict:
    """Applique le schéma puis charge toutes les entités. Renvoie les comptages."""
    print("Application du schéma…")
    N.apply_schema()

    print("Chargement des entités…")
    sites = build_sites()
    phases, sources = build_phases_sources()
    ref_rows, vocab = build_refs()

    counts = {}
    counts["sites"] = _run(SITE_CYPHER, sites, 200, "sites")
    counts["phases"] = _run(PHASE_CYPHER, phases, 200, "phases")
    counts["sources"] = _run(SOURCE_CYPHER, sources, 200, "sources")
    counts["refs"] = _run(REF_CYPHER, ref_rows, 100, "références")
    for kind, rows in vocab.items():
        counts[kind] = _run(VOCAB_CYPHER[kind], rows, 500, f"vocabulaire {kind}")
    return counts


def counts() -> dict:
    """Comptages courants du graphe (nœuds par label, relations par type)."""
    nodes = N.query(
        "MATCH (n) RETURN labels(n)[0] AS label, count(n) AS c ORDER BY label"
    )
    rels = N.query(
        "MATCH ()-[r]->() RETURN type(r) AS t, count(r) AS c ORDER BY t"
    )
    return {
        "nodes": {r[0]: r[1] for r in nodes["rows"]},
        "rels": {r[0]: r[1] for r in rels["rows"]},
    }