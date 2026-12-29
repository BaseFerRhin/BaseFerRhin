#!/usr/bin/env python3
"""Classeur Excel des sites fusionnés, à partir de fiches/donnees/fiches.csv. Requiert openpyxl.

Feuille « Sites » : une ligne par site proposé ou par fiche seule. Feuille « Fiches » : toutes les fiches, texte compris.
"""
import csv, re
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

R = Path(__file__).resolve().parents[1]
SORTIE = R / "data/dedup/BaseFerRhin_sites_fusionnes.xlsx"
MAX = 32000  # Excel limite une cellule à 32 767 caractères
csv.field_size_limit(10**7)
with open(R / "fiches/donnees/fiches.csv", encoding="utf-8") as f:
    fiches = list(csv.DictReader(f))
relu = (R / "data/dedup/decisions.csv").exists()

sites = {}
for r in fiches:
    sites.setdefault(r["regroupement"] or r["id"], []).append(r)

def reunir(m, champ):
    """Valeurs distinctes ; la source est indiquée dès que les fiches ne sont pas d'accord."""
    v = {}
    for r in m:
        if r[champ]:
            v.setdefault(r[champ], []).append(r["source"])
    if len(v) <= 1:
        return next(iter(v), "")
    return "\n".join(f"{x} [{', '.join(dict.fromkeys(s))}]" for x, s in v.items())

wb = Workbook(write_only=False)
lisez = wb.active
lisez.title = "Lisez-moi"
n = sum(len(m) > 1 for m in sites.values())
for l in [
    ["BaseFerRhin : sites fusionnés"],
    [f"{len(fiches)} fiches, {n} regroupements proposés, {len(sites)} sites après fusion."],
    ["Les décisions de relecture sont prises en compte." if relu else "Regroupements calculés par un programme. Aucune décision d'archéologue n'est encore prise en compte."],
    ["Feuille « Sites » : une ligne par site. Quand les sources diffèrent, chaque valeur est suivie de sa source entre crochets."],
    ["Feuille « Fiches » : toutes les fiches d'origine, avec leur texte. La colonne « regroupement » renvoie à la feuille « Sites »."],
    ["Position : remplie seulement si elle est précise. Dans « Sites », c'est celle de la première fiche localisée."],
    ["https://github.com/BaseFerRhin/BaseFerRhin/blob/V2/fiches/README.md"],
]:
    lisez.append(l)
lisez["A1"].font = Font(bold=True, size=14)
lisez["A7"].hyperlink = lisez["A7"].value
lisez.column_dimensions["A"].width = 120

def feuille(nom, entetes, lignes, largeurs):
    ws = wb.create_sheet(nom)
    ws.append(entetes)
    for l in lignes:
        ws.append([re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", x) if isinstance(x, str) else x for x in l])
    for row in ws.iter_rows(min_row=2):
        for c in row:
            if c.data_type == "f":  # un texte qui commence par « = » n'est pas une formule
                c.data_type = "s"
            c.alignment = Alignment(vertical="top", wrap_text=nom == "Sites")
    for c in ws[1]:
        c.font, c.fill = Font(bold=True, color="FFFFFF"), PatternFill("solid", fgColor="5A3A22")
    for i, w in enumerate(largeurs, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes, ws.auto_filter.ref = "C2", ws.dimensions

num = lambda x: float(x) if x else None
lignes = []
for k, m in sites.items():
    p = next((r for r in m if r["longitude"]), None) or {}
    lignes.append([k, m[0]["commune"], "regroupement proposé" if len(m) > 1 else "fiche seule", len(m), ", ".join(dict.fromkeys(r["source"] for r in m)),
        ", ".join(sorted({e for r in m for e in r["numeros_officiels"].split(", ") if e})), reunir(m, "lieu_dit"), reunir(m, "datation"), reunir(m, "nature"),
        num(p.get("x_l93")), num(p.get("y_l93")), num(p.get("longitude")), num(p.get("latitude")), "\n".join(r["id"] for r in m), m[0]["fiche"]])
feuille("Sites", ["site", "commune", "type", "nombre_de_fiches", "sources", "numeros_officiels", "lieux_dits", "datations", "natures", "x_l93", "y_l93",
    "longitude", "latitude", "fiches", "lien"], lignes, [14, 22, 20, 9, 28, 16, 45, 50, 35, 11, 11, 11, 11, 45, 40])

champs = [c for c in fiches[0] if c != "texte"]
nombres = {"x_l93", "y_l93", "longitude", "latitude", "page_pdf"}
feuille("Fiches", champs + ["texte", "texte_suite"],
    [[(num(r[c]) if c in nombres else r[c]) for c in champs] + [r["texte"][:MAX], r["texte"][MAX:]] for r in fiches], [28, 13, 15, 22, 12, 40, 16, 40, 16, 24, 30] + [11] * 5 + [40, 80, 20])
wb.save(SORTIE)
print(len(sites), "sites,", n, "regroupements,", len(fiches), "fiches")
