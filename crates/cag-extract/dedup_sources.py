#!/usr/bin/env python3
"""Recherche de doublons / informations complémentaires entre les sites CAG 67/1
et les fichiers 20*.csv, 20*.xlsx, 20*.ods, ea_fr.dbf, 2026_afeaf_lineaire.dbf de RawData/GrosFichiers - Béhague.

Sorties (dans out/) : reference_sources.jsonl, site_matches.json, duplicates_report.csv
Usage: dedup_sources.py [out_dir] [raw_dir]
"""
import csv, glob, json, re, sys, unicodedata, warnings
from pathlib import Path
from difflib import SequenceMatcher
import pandas as pd
from pyproj import Transformer

warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).parent))
from dbf_reader import read_dbf

out = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
RAW = Path(sys.argv[2] if len(sys.argv) > 2 else "../../RawData/GrosFichiers - Béhague")
L93 = Transformer.from_crs(2154, 4326, always_xy=True)


def norm(s):
    s = unicodedata.normalize("NFD", str(s).lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.replace("œ", "oe").replace("ß", "ss")
    s = re.sub(r"\bsaint(e?)\b", r"st\1", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def nld(s):  # normalisation lieu-dit (variantes allemandes ae/oe/ue)
    s = norm(s)
    return re.sub(r"ae|oe|ue", lambda m: m.group()[0], s)


STOP = set("""lieu dit lieux dits zac rue route chemin de du des la le les l d der die das dem den im am auf in an bei zum zur
rd n site sites ancien ancienne nouveau nouvelle zone lotissement village centre eglise cimetiere ecole mairie gare bourg
habitat fosse fosses silo silos enclos funeraire funeraires inhumation inhumations tumulus necropole depot sepulture tombe
age du fer bronze hallstatt tene gallo romain et ou sur sous pres aux au a en un une ferme maison nord sud est ouest
indetermine indetermines vestiges structure structures occupation fosse fosses cave caves puits mobilier
sans precision ign groupe etape etapes phase tum tombes objet metallique divers environnement batiment voie campement enceinte
rff cos lgv tronçon troncon localisation inconnue entre pres foret bois commune sablière sabliere graviere extension complexe
parc activites activite zae za pda tspo""".split())

PERIOD_FAMILY = [
    ("BRONZE", r"bronze|\bBF\b|\bBM\b|\bBA\b|EURBRO"),
    ("FER", r"\bfer\b|hallstatt|\bha\b|\bha ?[cd]|tene|\blt\b|\blt ?[a-d]|laten|protohist|EURFER|HALL|LATEN"),
    ("ROMAIN", r"romain|gallo|antique|EURGAL|IIe siecle|empire"),
    ("MEROVINGIEN", r"merov|haut moyen|carolingien|EURMER"),
    ("NEOLITHIQUE", r"neolith|EURNEO"),
]


def fam_of_text(t):
    t = norm(t) if t else ""
    raw = str(t)
    fam = set()
    for name, pat in PERIOD_FAMILY:
        if re.search(pat.lower(), raw):
            fam.add(name)
    return fam


def fam_of_periods(periods):
    f = set()
    for p in periods:
        if p == "BRONZE": f.add("BRONZE")
        elif p in ("HALLSTATT", "LA_TENE", "AGE_DU_FER"): f.add("FER")
        elif p in ("GALLO_ROMAIN", "ROMAIN"): f.add("ROMAIN")
        elif p == "MEROVINGIEN": f.add("MEROVINGIEN")
        elif p == "NEOLITHIQUE": f.add("NEOLITHIQUE")
    return f


# ---------- communes CAG ----------
communes = {c["id"]: c for c in map(json.loads, open(out / "communes.jsonl", encoding="utf-8"))}
cidx = {}
for cid, c in communes.items():
    keys = {norm(c["name"])}
    m = re.match(r"Rattachée à ([^(]+)", c.get("note") or "")
    for k in keys:
        cidx.setdefault(k, set()).add(cid)


def communes_for(name):
    res = set()
    for part in re.split(r"\s*[/;,]\s*|\s+et\s+", str(name)):
        k = norm(part)
        if not k: continue
        if k in cidx: res |= cidx[k]; continue
        for key, ids in cidx.items():
            if key.startswith(k + " ") or k.startswith(key + " "):
                res |= ids
    return res


api = json.load(open(out / "communes_geo_api.json", encoding="utf-8"))
insee_name = {c["code"][2:]: c["nom"] for c in api}  # '001' -> Achenheim


def l93(x, y):
    try:
        x, y = float(x), float(y)
        if x > 100000 and y > 1000000:
            lon, lat = L93.transform(x, y)
            return round(lon, 6), round(lat, 6)
    except Exception:
        pass
    return None, None


refs = []


def add(source, file, row, commune, lieu, period="", typ="", lon=None, lat=None, ident=""):
    refs.append(dict(source=source, file=file, row=row, commune=str(commune).strip(), lieu_dit=str(lieu or "").strip(),
                     period=str(period or "").strip(), type=str(typ or "").strip(), lon=lon, lat=lat, ident=str(ident or "")))


def val(v):
    return "" if pd.isna(v) else str(v)


# 1. Inhumations silos
f = "20240419_Inhumations silos (1).xlsx"
d = pd.read_excel(RAW / f)
seen = set()
for i, r in d.iterrows():
    if str(r["Département"]).strip() != "67": continue
    key = (r["Site"], r["Lieu dit"], r["X(L93)"], r["Y(L93)"])
    if key in seen: continue
    seen.add(key)
    lon, lat = l93(r["X(L93)"], r["Y(L93)"])
    add("inhumations_silos", f, i + 2, r["Site"], val(r["Lieu dit"]), typ="inhumation en silo", lon=lon, lat=lat, ident=f"année {val(r['Année fouille'])}")
# 2. habitats / tombes riches
f = "20240425_habitats-tombes riches_Als-Lor (1).xlsx"
d = pd.read_excel(RAW / f)
for i, r in d.iterrows():
    if str(r["Dept/Land"]).strip() != "67": continue
    add("habitats_tombes_riches", f, i + 2, r["Commune"], val(r["Lieudit"]), period=val(r["Datation"]), typ=val(r["type"]))
# 3. mobilier sépultures (ods) - sans département : filtré par commune
f = "20240425_mobilier_sepult_def (1).ods"
for sh in ("Sheet1", "Feuille3"):
    d = pd.read_excel(RAW / f, sheet_name=sh, engine="odf", header=0 if sh == "Sheet1" else None)
    c0, c1 = (d.columns[0], d.columns[1]) if sh == "Sheet1" else (0, 1)
    seen = set()
    for i, r in d.iterrows():
        k = (val(r[c0]), val(r[c1]))
        if k in seen or not k[0]: continue
        seen.add(k)
        add("mobilier_sepultures", f, f"{sh}:{i + 2}", k[0], k[1], typ="sépulture")
# 4. nécropoles BFIIIb-HaD3
f = "20250324_necropoles_BFIIIb-HaD3_Als-Lor (1).xlsx"
d = pd.read_excel(RAW / f)
for i, r in d.iterrows():
    if str(r["Dept"]).strip() != "67": continue
    lon, lat = l93(r["Coordonnées x (Lambert 93)"], r["Coordonnées y (Lambert 93)"])
    add("necropoles_BFIIIb_HaD3", f, i + 2, r["Commune"], val(r["Nom"]), period=val(r["Datation"]), typ="nécropole", lon=lon, lat=lat)
# 5. Patriarche âge du Fer
f = "20250806_Patriarche_ageFer.xlsx"
d = pd.read_excel(RAW / f)
ea_coords = {}
fl, ea = read_dbf(RAW / "ea_fr.dbf")
for r in ea:
    try: ea_coords[r["NUMERO"]] = (float(r["X_DEGRE"]), float(r["Y_DEGRE"]))
    except Exception: pass
for i, r in d.iterrows():
    num = str(r["Numero_de_l_EA"])
    if not num.startswith("67"): continue
    parts = [p.strip() for p in str(r["Identification_de_l_EA"]).split(" / ")]
    lieu = " ; ".join([val(r["Nom_et_ou_adresse"])] + parts[3:])
    lon, lat = ea_coords.get(num, (None, None))
    add("patriarche_ageFer", f, i + 2, r["Nom_de_la_commune"], lieu, period=" ".join(parts[3:]), typ=parts[-1], lon=lon, lat=lat, ident=num)
# 6. ArkeoGIS (Bade-Wurtemberg)
for f in ("20250806_ADAB2011_ArkeoGis.csv", "20250806_LoupBernard_ArkeoGis.csv"):
    d = pd.read_csv(RAW / f, sep=";", encoding="utf-8", encoding_errors="replace")
    for i, r in d.iterrows():
        add("arkeogis_" + f.split("_")[1], f, i + 2, r["MAIN_CITY_NAME"], r["SITE_NAME"], period=val(r["STARTING_PERIOD"]),
            typ=val(r["CARAC_LVL1"]), lon=r["LONGITUDE"], lat=r["LATITUDE"], ident=str(r["SITE_SOURCE_ID"]))
# 7. ea_fr.dbf
for i, r in enumerate(ea):
    code = r["COMMUNE_PP"].split()[-1] if r["COMMUNE_PP"] else ""
    lieu = " ; ".join(x for x in (r["LIEU_IGN"], r["LIEU_CADAS"], r["NOMUSUEL"]) if x)
    try: lon, lat = float(r["X_DEGRE"]), float(r["Y_DEGRE"])
    except Exception: lon = lat = None
    add("ea_fr_dbf", "ea_fr.dbf", i + 1, insee_name.get(code, code), lieu, period=r["EA_IDENT"], typ=r["VESTIGES"], lon=lon, lat=lat, ident=r["NUMERO"])
# 8. AFEAF linéaire
fl, rows = read_dbf(RAW / "2026_afeaf_lineaire.dbf", enc="utf-8")
for i, r in enumerate(rows):
    if r["b"] != "Bas-Rhin": continue
    add("afeaf_lineaire", "2026_afeaf_lineaire.dbf", i + 1, r["c"], r["d"], period=r["f"], typ=r["e"], ident=f"id {r['id']}")

with open(out / "reference_sources.jsonl", "w", encoding="utf-8") as fo:
    for r in refs: fo.write(json.dumps(r, ensure_ascii=False) + "\n")

# ---------- appariement ----------
sites = [json.loads(l) for l in open(out / "sites.jsonl", encoding="utf-8")]
by_commune = {}
for s in sites: by_commune.setdefault(s["commune_id"], []).append(s)
for s in sites:
    s["_n"] = " " + nld(s["text"]) + " "
    s["_fam"] = fam_of_periods(s["periods"])


def sig_pieces(lieu):
    pieces = []
    for p in re.split(r"[;,/()]| ou ", lieu):
        toks = [t for t in nld(p).split() if t not in STOP and len(t) >= 4 and not t.isdigit()]
        if toks: pieces.append(toks)
    return pieces


matches = {}  # site_id -> list
same_commune = {}
for ref in refs:
    if ref["source"].startswith("arkeogis_"):  # Bade-Wurtemberg : hors périmètre (homonymes type Friesenheim)
        ref["_cids"] = []
        continue
    cids = communes_for(ref["commune"])
    ref["_cids"] = sorted(cids)
    if not cids: continue
    pieces = sig_pieces(ref["lieu_dit"]) if ref["source"] != "patriarche_ageFer" or True else []
    rfam = fam_of_text(ref["period"] + " " + ref["type"])
    for cid in cids:
        for s in by_commune.get(cid, []):
            same_commune.setdefault(s["id"], set()).add(ref["source"])
            hit = None
            for toks in pieces:
                phrase = " ".join(toks)
                if len(phrase) >= 5 and f" {phrase} " in s["_n"]:
                    hit = phrase; break
            if hit:
                overlap = bool(rfam & s["_fam"]) if rfam else None
                matches.setdefault(s["id"], []).append(dict(
                    source=ref["source"], file=ref["file"], row=ref["row"], ref_commune=ref["commune"], ref_lieu_dit=ref["lieu_dit"],
                    ref_period=ref["period"][:120], ref_type=ref["type"], ref_id=ref["ident"], matched_on=hit,
                    period_overlap=overlap, lon=ref["lon"], lat=ref["lat"]))

status = {}
for s in sites:
    ms = matches.get(s["id"], [])
    if any(m["period_overlap"] for m in ms): st = "DOUBLON_PROBABLE"
    elif ms: st = "MEME_LIEU_DIT"
    else: st = "UNIQUE"
    status[s["id"]] = dict(status=st, matches=ms, same_commune_sources=sorted(same_commune.get(s["id"], [])))
json.dump(status, open(out / "site_matches.json", "w", encoding="utf-8"), ensure_ascii=False)

with open(out / "duplicates_report.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f, delimiter=";")
    w.writerow(["site_id", "commune", "status", "cag_periods", "source", "file", "row", "ref_commune", "ref_lieu_dit", "ref_period", "ref_type", "ref_id", "matched_on", "period_overlap", "lon", "lat"])
    for s in sites:
        for m in status[s["id"]]["matches"]:
            w.writerow([s["id"], s["commune_name"], status[s["id"]]["status"], ",".join(s["periods"]), m["source"], m["file"], m["row"], m["ref_commune"],
                        m["ref_lieu_dit"], m["ref_period"], m["ref_type"], m["ref_id"], m["matched_on"], m["period_overlap"], m["lon"], m["lat"]])

from collections import Counter
print("références chargées:", Counter(r["source"] for r in refs))
unm = Counter(r["source"] for r in refs if not r["_cids"])
print("références sans commune CAG:", dict(unm))
print("statuts:", Counter(v["status"] for v in status.values()))
print("matches par source:", Counter(m["source"] for v in status.values() for m in v["matches"]))
