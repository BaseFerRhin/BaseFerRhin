#!/usr/bin/env python3
"""Extrait l'index du CAG 67/1 (pages 661-735) en CSV.

Sorties (out/) :
  index.csv            une ligne par (terme, commune, n° d'index `N*`) pour les index alphabétique, thématique, lieux-dits
  index_inscriptions.csv, index_communes.csv, index_figures.csv, index_entries.jsonl
Usage: index_extract.py [out_dir] [pdf]
"""
import csv, json, re, subprocess, sys
from pathlib import Path

out = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
PDF = Path(sys.argv[2] if len(sys.argv) > 2 else "../../RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf")
FIRST, LAST = 661, 735

SECTIONS = [("Index alphabétique", "alphabetique"), ("Index thématique", "thematique"), ("Index des inscriptions", "inscriptions"),
            ("Index des communes", "communes"), ("Index des lieux-dits", "lieux_dits"), ("Index des figures", "figures"),
            ("Index des tableaux", "tableaux"), ("Table des matières", "matieres")]
NOISE = re.compile(r"^(CAG 67/1|Index|\d{3})$")

txt = subprocess.run(["pdftotext", "-f", str(FIRST), "-l", str(LAST), str(PDF), "-"], capture_output=True, text=True).stdout
pages = txt.split("\f")
lines = []  # (page, section, line)
section = None
for i, pg in enumerate(pages):
    page = FIRST + i
    for l in pg.splitlines():
        l = l.strip()
        if not l or NOISE.match(l): continue
        for head, key in SECTIONS:
            if l.startswith(head):
                section = key; break
        else:
            if section: lines.append((page, section, l))

COM = re.compile(r"\b(\d{3})\b(?:\s*\(((?:[^()]|\([^()]*\))*)\))?")


def parse_refs(refs):
    """'028 (10*), 060 (16*, 39*), 330, 180 (13* [tab. 7]), 099 (7* ?)' -> [(commune, star, tab, incertain, plage)]"""
    res = []
    refs = refs.replace("\u00a0", " ")
    for m in re.finditer(r"(?<![\d\*])(\d{3})(?![\d\*])(?:\s*\(((?:[^()]|\([^()]*\))*)\))?", refs):
        num, inner = m.group(1), m.group(2)
        if inner is None:
            res.append((num, None, None, False, False)); continue
        parts = re.split(r",\s*(?![^\[]*\])", inner)
        got = False
        for p in parts:
            tab = re.findall(r"tab\.\s*([\d et,]+)", p)
            unc = "?" in p
            rng = re.search(r"(\d+)\*\s*à\s*(\d+)\*", p)
            if rng:
                for k in range(int(rng.group(1)), int(rng.group(2)) + 1):
                    res.append((num, k, tab[0].strip() if tab else None, unc, True)); got = True
                continue
            st = re.findall(r"(\d+)\*", p)
            for s in st:
                res.append((num, int(s), tab[0].strip() if tab else None, unc, False)); got = True
            if not st and (tab or unc):
                res.append((num, None, tab[0].strip() if tab else None, unc, False)); got = True
        if not got: res.append((num, None, None, "?" in inner, False))
    return res


def entries_for(section_key, heading_re=None):
    rows, cur, ctx = [], None, {"h1": "", "h2": ""}
    def flush():
        nonlocal cur
        if cur: rows.append(cur); cur = None
    for page, sec, l in lines:
        if sec != section_key: continue
        if section_key == "thematique":
            m = re.match(r"^([IVX]+) - (.+)$", l)
            if m and ":" not in l: flush(); ctx = {"h1": f"{m.group(1)} - {m.group(2)}", "h2": ""}; continue
            m = re.match(r"^(\d+) - (.+)$", l)
            if m and ":" not in l: flush(); ctx["h2"] = f"{m.group(1)} - {m.group(2)}"; continue
        l = re.sub(r"^-[A-ZÀ-Ý]-?(?=[a-zà-ÿ0-9])", "", l)  # rubrique de lettre « -A- » collée au 1er terme
        m = re.match(r"^([^\d\(\[•=\-][^:]{0,140}?)\s?:\s?(.*)$", l)
        if m and not l.startswith(("N.B", "(les noms", "La référence", "Le nom")):
            flush(); cur = dict(page=page, term=m.group(1).strip(), refs=m.group(2), **ctx)
        elif cur: cur["refs"] += " " + l
    flush()
    return rows


def base_qual(term):
    m = re.match(r"^(.*?)\s*\(([^()]*)\)\s*$", term)
    return (m.group(1).strip(), m.group(2).strip()) if m else (term, "")


all_rows, entries = [], []
for key in ("alphabetique", "thematique", "lieux_dits"):
    for e in entries_for(key):
        refs = parse_refs(e["refs"])
        base, qual = base_qual(e["term"]) if key != "lieux_dits" else (e["term"], "")
        entries.append(dict(section=key, page=e["page"], term=e["term"], refs=e["refs"], h1=e.get("h1", ""), h2=e.get("h2", "")))
        if not refs:
            all_rows.append(dict(section=key, theme=e.get("h1", ""), sous_theme=e.get("h2", ""), term=e["term"], term_base=base, qualifier=qual,
                                 commune_number="", commune_id="", star="", tab="", incertain="", plage="", page=e["page"], entry=e["refs"]))
        for num, star, tab, unc, rng in refs:
            all_rows.append(dict(section=key, theme=e.get("h1", ""), sous_theme=e.get("h2", ""), term=e["term"], term_base=base, qualifier=qual,
                                 commune_number=num, commune_id=f"67-{num}", star=star if star is not None else "", tab=tab or "",
                                 incertain="oui" if unc else "", plage="oui" if rng else "", page=e["page"], entry=e["refs"]))

# lien avec les sites (commune + n° d'index N*)
sites = {}
if (out / "sites.jsonl").exists():
    for s in map(json.loads, open(out / "sites.jsonl", encoding="utf-8")):
        if s["index_star"] is not None: sites[(s["commune_id"], s["index_star"])] = s["id"]
for r in all_rows:
    r["site_id"] = sites.get((r["commune_id"], r["star"]), "") if r["star"] != "" else ""

cols = ["section", "theme", "sous_theme", "term", "term_base", "qualifier", "commune_number", "commune_id", "star", "site_id", "tab", "incertain", "plage", "page", "entry"]
with open(out / "index.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=cols, delimiter=";", lineterminator="\r\n"); w.writeheader(); w.writerows(all_rows)
with open(out / "index_entries.jsonl", "w", encoding="utf-8") as f:
    for e in entries: f.write(json.dumps(e, ensure_ascii=False) + "\n")

# index des communes
com_rows = []
buf = ""
for page, sec, l in lines:
    if sec != "communes": continue
    if l.startswith("Le nom de la commune"): continue
    m = re.match(r"^(\d{3}) - (.+?)(?:\s*\(([A-Z]{1,2}\s?[\d\-]*)\))?$", l)
    if m: com_rows.append(dict(commune_number=m.group(1), commune_id=f"67-{m.group(1)}", name=m.group(2).strip(), carte=m.group(3) or "", page=page))
with open(out / "index_communes.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=["commune_number", "commune_id", "name", "carte", "page"], delimiter=";", lineterminator="\r\n"); w.writeheader(); w.writerows(com_rows)

# index des figures : « Fig. N - légende : p. X » (légende sur plusieurs lignes ; « Fig. 433 et 434 », « Fig. 86 a, b, et c »)
fig_rows, cur = [], None
def flush_fig():
    if cur:
        nums = [int(x) for x in re.findall(r"\d+", cur["spec"])]
        suf = re.sub(r"\s+", " ", re.sub(r"\d+", "", cur["spec"])).strip(" ,")
        for n in nums:
            fig_rows.append(dict(figure=n, suffixe=suf if len(nums) == 1 else "", legende=cur["legende"], page_index=cur["page_index"], groupe=cur["spec"] if len(nums) > 1 else ""))
for page, sec, l in lines:
    if sec != "figures": continue
    m = re.match(r"^Fig\.\s*(\d[^-–]*?)\s*[-–]\s+(.*)$", l)
    if m:
        flush_fig()
        cur = dict(spec=m.group(1), legende=m.group(2), page_index=page)
    elif cur: cur["legende"] += " " + l
flush_fig()
for r in fig_rows:
    m = re.search(r"\s*:\s*pp?\.\s*([\d\-– ,et]+)\s*$", r["legende"])
    r["page_livre"] = m.group(1).strip() if m else ""
    if m: r["legende"] = r["legende"][:m.start()].strip()
with open(out / "index_figures.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=["figure", "suffixe", "groupe", "legende", "page_livre", "page_index"], delimiter=";", lineterminator="\r\n"); w.writeheader(); w.writerows(fig_rows)

# index des tableaux : « Tableau N - légende : p. X » ; table des matières : lignes brutes
tab_rows, cur = [], None
for page, sec, l in lines:
    if sec != "tableaux": continue
    m = re.match(r"^Tableau\s+(\d+)\s*[-–]\s*(.*)$", l)
    if m:
        if cur: tab_rows.append(cur)
        cur = dict(tableau=int(m.group(1)), legende=m.group(2), page_index=page)
    elif cur: cur["legende"] += " " + l
if cur: tab_rows.append(cur)
for r in tab_rows:
    m = re.search(r"\s*:\s*pp?\.\s*([\d\-– ,et]+)\s*$", r["legende"])
    r["page_livre"] = m.group(1).strip() if m else ""
    if m: r["legende"] = r["legende"][:m.start()].strip()
with open(out / "index_tableaux.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=["tableau", "legende", "page_livre", "page_index"], delimiter=";", lineterminator="\r\n"); w.writeheader(); w.writerows(tab_rows)
mat = [(p, l) for p, s_, l in lines if s_ == "matieres"]
with open(out / "table_des_matieres.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f, delimiter=";", lineterminator="\r\n"); w.writerow(["ligne", "page_index"]); [w.writerow([l, p]) for p, l in mat]

# index des inscriptions : « • Divinité : » puis « 437 (12*) = C.I.L., XIII, n° 5992. »
ins_rows, ctx, bullet, buf = [], {"groupe": "", "sous_groupe": ""}, "", None
def flush_ins():
    global buf
    if buf:
        m = re.match(r"^(\d{3})(?:\s*\(([^)]*)\))?\s*(.*?)\s*=\s*(.*)$", buf)
        if m:
            star = re.findall(r"(\d+)\*", m.group(2) or "")
            ins_rows.append(dict(groupe=ctx["groupe"], sous_groupe=ctx["sous_groupe"], rubrique=bullet, commune_number=m.group(1),
                                 commune_id=f"67-{m.group(1)}", star=star[0] if star else "", precision=m.group(3).strip(), reference=m.group(4).strip(), page=buf_page))
        else:
            ins_rows.append(dict(groupe=ctx["groupe"], sous_groupe=ctx["sous_groupe"], rubrique=bullet, commune_number="", commune_id="", star="", precision="", reference=buf, page=buf_page))
    buf = None
buf_page = 0
for page, sec, l in lines:
    if sec != "inscriptions": continue
    if l.startswith("La référence à la commune") or l.startswith("précède les références"): continue
    if re.match(r"^[A-Z]\) ", l): flush_ins(); ctx = {"groupe": l, "sous_groupe": ""}; continue
    if re.match(r"^[IVX]+ - ", l): flush_ins(); ctx["sous_groupe"] = l; bullet = ""; continue
    if l.startswith("•"): flush_ins(); bullet = l.lstrip("• ").rstrip(" :"); continue
    if re.match(r"^\d{3}\b", l): flush_ins(); buf, buf_page = l, page; continue
    if buf is not None: buf += " " + l
    else: bullet = (bullet + " " + l).strip() if l.endswith(":") else bullet
flush_ins()
with open(out / "index_inscriptions.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=["groupe", "sous_groupe", "rubrique", "commune_number", "commune_id", "star", "precision", "reference", "page"], delimiter=";", lineterminator="\r\n")
    w.writeheader(); w.writerows(ins_rows)

from collections import Counter
print("index.csv:", len(all_rows), "lignes ;", Counter(r["section"] for r in all_rows))
print("entrées:", Counter(e["section"] for e in entries))
print("tableaux:", len(tab_rows), "| table des matières:", len(mat))
print("communes:", len(com_rows), "| figures:", len(fig_rows), "| inscriptions:", len(ins_rows))
print("lignes avec site_id:", sum(1 for r in all_rows if r["site_id"]), "sur", sum(1 for r in all_rows if r["star"] != ""))
