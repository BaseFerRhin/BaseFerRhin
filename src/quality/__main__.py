"""CLI: ``python -m src.quality [--output-dir data/output] [--fix]``.

Audits the exported site data and writes quality reports. Read-only by
default; ``--fix`` applies safe corrections (source_references cleanup).
Exits non-zero only on fatal errors (missing input files), never on data
findings.
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

from .audit import PROJECT_ROOT, audit_sites
from .report import write_reports

DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "data" / "output"


def main() -> None:
    parser = argparse.ArgumentParser(
        description="BaseFerRhin — audit qualité des données exportées"
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Répertoire contenant sites.csv et sites.geojson (défaut: data/output)",
    )
    parser.add_argument(
        "--fix",
        action="store_true",
        help="Appliquer les corrections sûres (nettoyage source_references)",
    )
    parser.add_argument(
        "--verify",
        action="store_true",
        help="Enchaîner avec la vérification croisée des points (src/verify)",
    )
    parser.add_argument(
        "--review",
        action="store_true",
        help="Générer la revue unifiée + audit trail (review_report/audit_trail)",
    )
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    log = logging.getLogger(__name__)

    if args.review:
        _run_review(args.output_dir)
        sys.exit(0)

    if args.verify:
        from src.verify.runner import run_verification

        run_verification(output_dir=args.output_dir)
        print()
        print("  Vérification croisée terminée → "
              f"{args.output_dir / 'verification_report.md'}")
        print()
        sys.exit(0)

    csv_path = args.output_dir / "sites.csv"
    geojson_path = args.output_dir / "sites.geojson"

    try:
        result = audit_sites(csv_path, geojson_path, fix=args.fix)
    except FileNotFoundError as exc:
        log.error("%s", exc)
        sys.exit(1)

    json_path, md_path = write_reports(result, args.output_dir)

    summary = result.stats.get("summary", {})
    print()
    print("  BaseFerRhin — audit qualité des données")
    print(f"  Sites                : {summary.get('total_sites', '?')}")
    print(f"  Géolocalisés         : {summary.get('geolocalised_sites', '?')}")
    print(f"  Phases (CSV)         : {summary.get('total_phase_rows', '?')}")
    print(f"  Non géolocalisés     : {result.stats['missing_coordinates']['count']}")
    print(f"  Coordonnées hors zone: {result.stats['coordinate_bounds']['count']}")
    dat = result.stats["missing_datation"]
    print(f"  Datation manquante   : {dat['phases']}/{dat['total_phases']} ({dat['rate'] * 100:.1f} %)")
    sp = result.stats["missing_sous_periode"]
    print(f"  Sous-période manquante: {sp['phases']}/{sp['total_phases']} ({sp['rate'] * 100:.1f} %)")
    sr = result.stats["source_references"]
    print(f"  Références absolues  : {sr['rows_with_absolute']}")
    if result.fixed:
        print(f"  Réécritures appliquées: {sr['rewritten']}")
    print(f"  Périodes hors vocab. : {result.stats['period_vocabulary']['count']}")
    print()
    print(f"  Rapport JSON : {json_path}")
    print(f"  Rapport MD   : {md_path}")
    print()

    sys.exit(0)


def _run_review(output_dir: Path) -> None:
    """Generate the unified review report + audit trail from existing reports."""
    import json as _json

    from .cag67 import build_cag67_items
    from .review import build_review, load_sites_index, write_review_reports

    log = logging.getLogger(__name__)
    quality_path = output_dir / "quality_report.json"
    verification_path = output_dir / "verification_report.json"
    if not quality_path.exists() or not verification_path.exists():
        log.error(
            "Rapports absents (%s / %s) — lancez d'abord l'audit et la vérification",
            quality_path.name,
            verification_path.name,
        )
        sys.exit(1)

    quality = _json.loads(quality_path.read_text(encoding="utf-8"))
    verification = _json.loads(verification_path.read_text(encoding="utf-8"))
    sites_index = load_sites_index(output_dir / "sites.csv")

    db_path = PROJECT_ROOT / "src" / "keplergl" / "data" / "sites.duckdb"
    cag_items = build_cag67_items(db_path) if db_path.exists() else []
    if not cag_items:
        log.warning("Aucun site CAG 67/1 trouvé dans %s", db_path)

    review = build_review(quality, verification, sites_index, cag_items)
    review_path, trail_path = write_review_reports(review, output_dir)

    print()
    print("  BaseFerRhin — revue unifiée + audit trail")
    print(f"  Questions ouvertes : {review['summary']['open_questions']}")
    print(f"  dont CAG 67/1      : {len(cag_items)} {review['summary']['cag67']}")
    print(f"  Modifications      : {review['summary']['modifications']}")
    print(f"  Rapport revue : {review_path}")
    print(f"  Audit trail  : {trail_path}")
    print()


if __name__ == "__main__":
    main()