"""CLI: ``python -m src.verify [--output-dir data/output] [--db PATH]``.

Thin wrapper around :func:`src.verify.runner.run_verification`. Deterministic;
exits non-zero only on fatal errors (missing DuckDB), never on findings or
unavailable references.
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
from pathlib import Path

from .runner import DEFAULT_DB, DEFAULT_OUTPUT_DIR, PROJECT_ROOT, load_sites, run_verification

logger = logging.getLogger(__name__)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="BaseFerRhin — vérification croisée des points"
    )
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR)
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    parser.add_argument(
        "--skip-geocode",
        action="store_true",
        help="Ne pas appeler les géocodeurs (rapport sans référence CAG géocodée)",
    )
    parser.add_argument(
        "--ocr-cag67",
        action="store_true",
        help="Lancer l'OCR reprenable du CAG 67 (lent, tâche de fond)",
    )
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    db_path = args.db
    if os.environ.get("DUCKDB_PATH"):
        db_path = Path(os.environ["DUCKDB_PATH"])

    try:
        load_sites(db_path)  # fail fast on missing DuckDB
    except FileNotFoundError as exc:
        logger.error("%s", exc)
        sys.exit(1)

    result = run_verification(
        output_dir=args.output_dir,
        db_path=db_path,
        skip_geocode=args.skip_geocode,
        ocr_cag67_flag=args.ocr_cag67,
    )

    print()
    print("  BaseFerRhin — vérification croisée des points")
    print(f"  Sites                : {result['total_sites']}")
    for ref, ok in result["references_available"].items():
        print(f"  Référence {ref:<10}: {'oui' if ok else 'indisponible'}")
    by_verdict: dict[str, int] = {}
    for r in result["sites"]:
        by_verdict[r["verdict"]] = by_verdict.get(r["verdict"], 0) + 1
    for v, n in sorted(by_verdict.items()):
        print(f"  {v:<16}: {n}")
    print()
    print(f"  Rapport JSON : {args.output_dir / 'verification_report.json'}")
    print(f"  Rapport MD   : {args.output_dir / 'verification_report.md'}")
    print()
    sys.exit(0)


if __name__ == "__main__":
    main()