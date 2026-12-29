#!/usr/bin/env python3
"""Convertit les JSONL de out/ en CSV (UTF-8 BOM) et en un classeur xlsx."""
import csv, json, sys
from pathlib import Path

out = Path(sys.argv[1] if len(sys.argv) > 1 else "out")


def load(name):
    return [json.loads(l) for l in open(out / f"{name}.jsonl", encoding="utf-8")]


def flat(r):
    d = {}
    for k, v in r.items():
        if k == "source":
            d["page_start"], d["page_end"] = v["page_start"], v["page_end"]
        elif isinstance(v, list):
            d[k] = " # ".join(map(str, v))
        elif isinstance(v, dict):
            d[k] = json.dumps(v, ensure_ascii=False)
        else:
            d[k] = v
    return d


tables = {
    "communes": load("communes"),
    "sites": load("sites"),
    "figures": load("figures"),
    "lines": load("lines"),
    "bibliography": load("bibliography"),
    "bibliography_sigles": load("bibliography_sigles"),
    "bibliography_sources_antiques": load("bibliography_sources_antiques"),
    "bibliography_unresolved": load("bibliography_unresolved"),
    "site_references": load("site_references"),
    "sites_enriched": load("sites_enriched"),
}
try:
    from openpyxl import Workbook
    wb = Workbook(write_only=True)
except ImportError:
    wb = None
for name, rows in tables.items():
    rows = [flat(r) for r in rows]
    cols = list(rows[0].keys())
    with open(out / f"{name}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)
    if wb is not None and name not in ("lines", "site_references"):  # lines trop volumineux pour xlsx pratique
        ws = wb.create_sheet(name)
        ws.append(cols)
        for r in rows:
            ws.append([(str(v)[:32000] if isinstance(v, str) else v) for v in (r[c] for c in cols)])
    print(name, len(rows))
links = [{"site_id": r["site_id"], "commune_id": r["site_id"][:6], "kind": r["kind"], "authors_cites": ", ".join(r["authors"]), "year": r["year"], "pages": r["pages"],
          "citation_brute": r["raw"], "bib_id": r["bib_id"], "bib_candidates": " # ".join(r["bib_candidates"]), "citation_complete": r["citation"]} for r in load("site_references")]
with open(out / "bibliography_links.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=list(links[0].keys()), delimiter=",")
    w.writeheader(); w.writerows(links)
print("bibliography_links", len(links))
if wb is not None:
    wb.save(out / "cag_extraction.xlsx")
