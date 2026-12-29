#!/usr/bin/env python3
"""Exporte sites.jsonl au format d'import ArkeoGIS (23 colonnes, ';', CRLF)
+ colonnes supplémentaires METADATA (JSON) et RAW_TEXT (texte brut du PDF).

Usage: export_arkeogis.py [out_dir] [--iron-age-only]
"""
import csv, json, re, sys, unicodedata, urllib.request, ssl
from pathlib import Path

args = [a for a in sys.argv[1:] if not a.startswith("--")]
out = Path(args[0] if args else "out")
iron_only = "--iron-age-only" in sys.argv

COLS = ["SITE_AKG_ID", "DATABASE_NAME", "SITE_SOURCE_ID", "SITE_NAME", "MAIN_CITY_NAME", "GEONAME_ID",
        "PROJECTION_SYSTEM", "LONGITUDE", "LATITUDE", "ALTITUDE", "CITY_CENTROID", "STATE_OF_KNOWLEDGE",
        "OCCUPATION", "STARTING_PERIOD", "ENDING_PERIOD", "CARAC_NAME", "CARAC_LVL1", "CARAC_LVL2",
        "CARAC_LVL3", "CARAC_LVL4", "CARAC_EXP", "BIBLIOGRAPHY", "COMMENTS",
        "ARTEFACTS", "DATE_DEBUT_FOUILLE", "DATE_PUBLICATION_PREMIERE", "DATE_PUBLICATION_DERNIERE",
        "DATE_SITE_TEXTE", "DATE_SITE_DEBUT", "DATE_SITE_FIN", "METADATA", "RAW_TEXT"]
DB = "CAG 67/1 - Le Bas-Rhin (Flotté, Fuchs 2000)"

RANGES = {  # (début, fin) en années ; négatif = av. J.-C.
    "PALEOLITHIQUE": (-800000, -10001), "MESOLITHIQUE": (-10000, -5501), "NEOLITHIQUE": (-5500, -2201),
    "BRONZE": (-2200, -801), "HALLSTATT": (-800, -461), "LA_TENE": (-460, -26), "AGE_DU_FER": (-800, -26),
    "GALLO_ROMAIN": (-25, 450), "ROMAIN": (-25, 450), "MEROVINGIEN": (451, 750), "MOYEN_AGE": (751, 1500),
}
CARAC = {  # type CAG -> (NAME, LVL1, LVL2)
    "OPPIDUM": ("Immobilier", "Enceinte", ""), "HABITAT": ("Immobilier", "Habitat", ""),
    "NECROPOLE": ("Immobilier", "Funéraire", "Non renseigné"), "DEPOT": ("Immobilier", "Dépôt", ""),
    "SANCTUAIRE": ("Immobilier", "Rituel", "Édifice religieux"), "INDETERMINE": ("Immobilier", "Indéterminé", ""),
}


def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"\bsaint(e?)\b", r"st\1", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def load_centroids():
    cache = out / "communes_geo_api.json"
    if not cache.exists():
        ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
        url = "https://geo.api.gouv.fr/communes?codeDepartement=67&fields=nom,code,centre"
        cache.write_bytes(urllib.request.urlopen(url, context=ctx, timeout=30).read())
    return {norm(c["nom"]): c["centre"]["coordinates"] for c in json.load(open(cache, encoding="utf-8"))}


def periods_range(periods):
    ps = [p for p in periods if p in RANGES]
    if "GALLO_ROMAIN" in ps and "ROMAIN" in ps: ps.remove("ROMAIN")
    if "AGE_DU_FER" in ps and ("HALLSTATT" in ps or "LA_TENE" in ps): ps.remove("AGE_DU_FER")
    if not ps: return "Indéterminé", "Indéterminé"
    first = min(ps, key=lambda p: RANGES[p]); last = max(ps, key=lambda p: RANGES[p][1])
    f, l = RANGES[first], RANGES[last]
    return f"{f[0]}:{f[1]}", f"{l[0]}:{l[1]}"


def knowledge(t):
    t = t.lower()
    if re.search(r"fouill", t): return "Fouillé"
    if "sondage" in t: return "Sondé"
    if re.search(r"prospection a[ée]rienne|photographie a[ée]rienne", t): return "Prospecté aérien"
    if "prospection" in t: return "Prospecté au sol"
    return "Littérature"


def lieu_dit(t):
    m = re.match(r"^(?:Au|Aux|Dans le|Dans la)?\s*lieux?-dits?\s+(.+?)(?:\s*\(|\.\s|,\s+(?:en|à|lors|sur|dans)\b|$)", t, re.S) \
        or re.match(r"^(?:Au|Aux)\s+lieux?-dits?\s+(.+?)(?:\s*\(|\.\s|$)", t, re.S)
    return m.group(1).replace("\n", " ").strip(" ,;")[:90] if m else ""


def biblio(t, page_s, page_e):
    refs = ""
    i = t.rfind(" : ")
    if i >= 0 and re.search(r"\d{4}|p\. ?\d", t[i + 3:]):
        refs = t[i + 3:]
    pages = f"p. {page_s}" if page_s == page_e else f"p. {page_s}-{page_e}"
    return f"CAG 67/1, {pages}" + (f" # {refs.strip()}" if refs else "")


cent = load_centroids()
alt_file = out / "altitudes_ign.json"
alts = json.load(open(alt_file)) if alt_file.exists() else {}
mfile = out / "site_matches.json"
matches = json.load(open(mfile, encoding="utf-8")) if mfile.exists() else {}
enr = {e["id"]: e for e in map(json.loads, open(out / "sites_enriched.jsonl", encoding="utf-8"))} if (out / "sites_enriched.jsonl").exists() else {}
communes = {c["id"]: c for c in map(json.loads, open(out / "communes.jsonl", encoding="utf-8"))}
figs = {f["id"]: f for f in map(json.loads, open(out / "figures.jsonl", encoding="utf-8"))}


def centroid(c):
    for key in (c["name"], re.sub(r"^Rattachée à ", "", (c.get("note") or "").split("(")[0]).strip()):
        k = norm(key)
        if k in cent: return cent[k], key != c["name"]
    k = norm(c["name"])
    cands = [v for n, v in cent.items() if n.startswith(k + " ") or k.startswith(n + " ")]
    if len(cands) == 1: return cands[0], True
    return None, False


rows, missing = [], set()
for s in map(json.loads, open(out / "sites.jsonl", encoding="utf-8")):
    if iron_only and not s["iron_age"]: continue
    c = communes[s["commune_id"]]
    xy, approx = centroid(c)
    if xy is None: missing.add(c["name"])
    ld = lieu_dit(s["text"])
    en = enr.get(s["id"], {})
    mi = matches.get(s["id"], {"status": "NON_VERIFIE", "matches": [], "same_commune_sources": []})
    pts = {(round(m["lon"], 5), round(m["lat"], 5)) for m in mi["matches"] if m.get("lon") and m.get("lat")}
    pts = sorted(pts)
    from_match = None
    if pts:
        lons, lats = [p[0] for p in pts], [p[1] for p in pts]
        if (max(lons) - min(lons)) < 0.02 and (max(lats) - min(lats)) < 0.015:  # ~1,5 km
            lon_m, lat_m = round(sum(lons) / len(lons), 6), round(sum(lats) / len(lats), 6)
            from_match = (lon_m, lat_m)
    ty = s["site_type"]
    name_, lvl1, lvl2 = CARAC[ty]
    start, end = periods_range(s["periods"])
    ps, pe = s["source"]["page_start"], s["source"]["page_end"]
    if from_match:
        xy, approx = list(from_match), False
    alt_z, alt_origin = None, None
    if xy:
        alt_z = alts.get(f"{round(xy[0], 5)},{round(xy[1], 5)}")
        if alt_z is not None:
            alt_origin = "IGN RGE ALTI au lieu-dit apparié" if from_match else "IGN RGE ALTI au centre de la commune (altitude de la commune, pas du site)"
    meta = {
        "source": "CAG 67/1 Le Bas-Rhin", "file": s["source"]["file"], "page_start": ps, "page_end": pe,
        "commune_id": s["commune_id"], "commune_number": c["number"], "commune_name": c["name"],
        "commune_area_ha": c["area_ha"], "commune_alt_m": [c["alt_min_m"], c["alt_max_m"]],
        "seq": s["seq"], "index_star": s["index_star"], "code": s["code"], "lieu_dit": ld or None,
        "periods": s["periods"], "period_primary": s["period_primary"], "iron_age": s["iron_age"],
        "site_type_cag": ty, "confidence": s["confidence"], "figure_ids": s["figure_ids"],
        "figure_images": [figs[f]["image_file"] for f in s["figure_ids"] if f in figs and figs[f]["image_file"]],
        "has_coordinates": bool(from_match),
        "coordinate_origin": ("lieu-dit apparié dans " + ", ".join(sorted({m["source"] for m in mi["matches"] if m.get("lon")}))) if from_match
        else "centroïde communal (geo.api.gouv.fr)" + (" de la commune de rattachement" if approx else ""),
        "duplicate_status": mi["status"],
        "altitude_m": alt_z, "altitude_origine": alt_origin,
        "matches": [{k: m[k] for k in ("source", "file", "row", "ref_id", "ref_lieu_dit", "ref_period", "ref_type", "matched_on", "period_overlap")} for m in mi["matches"]],
        "same_commune_in_sources": mi["same_commune_sources"],
        "artefacts": en.get("artefacts", {}), "references": en.get("references", []), "reference_ids": en.get("reference_ids", []),
        "n_refs": en.get("n_refs"), "n_refs_resolues": en.get("n_refs_resolues"),
        "annees_fouille": en.get("annees_fouille"),
        "date_site_source": en.get("date_site_source"),
    }
    rows.append({
        "SITE_AKG_ID": "", "DATABASE_NAME": DB, "SITE_SOURCE_ID": s["id"],
        "SITE_NAME": f"{c['name']}, {ld}" if ld else c["name"], "MAIN_CITY_NAME": c["name"], "GEONAME_ID": "",
        "PROJECTION_SYSTEM": 4326, "LONGITUDE": xy[0] if xy else "", "LATITUDE": xy[1] if xy else "",
        "ALTITUDE": "" if alt_z is None else alt_z, "CITY_CENTROID": "Non" if (from_match or not xy) else "Oui", "STATE_OF_KNOWLEDGE": knowledge(s["text"]),
        "OCCUPATION": "Non renseigné", "STARTING_PERIOD": start, "ENDING_PERIOD": end,
        "CARAC_NAME": name_, "CARAC_LVL1": lvl1, "CARAC_LVL2": lvl2, "CARAC_LVL3": "", "CARAC_LVL4": "",
        "CARAC_EXP": "Non",
        "BIBLIOGRAPHY": (f"CAG 67/1, p. {ps}" + (f"-{pe}" if pe != ps else "") + (" # " + " # ".join(dict.fromkeys(en["references"])) if en.get("references") else "")) if en else biblio(s["text"], ps, pe),
        "ARTEFACTS": "|".join(sorted(en.get("artefacts", {}))),
        "DATE_DEBUT_FOUILLE": en.get("date_debut_fouille") or "", "DATE_PUBLICATION_PREMIERE": en.get("date_publication_premiere") or "",
        "DATE_PUBLICATION_DERNIERE": en.get("date_publication_derniere") or "", "DATE_SITE_TEXTE": en.get("date_site_texte") or "",
        "DATE_SITE_DEBUT": "" if en.get("date_site_debut") is None else en["date_site_debut"],
        "DATE_SITE_FIN": "" if en.get("date_site_fin") is None else en["date_site_fin"],
        "COMMENTS": f"CAG 67/1 - {c['id'][3:]} {c['name']} - {s['index_star']}* ({s['code']})".replace("None", "-")
                    + (f" # {mi['status']} : " + ", ".join(sorted({m['source'] for m in mi['matches']})) if mi["matches"] else "")
                    + f" # PERIODES : {', '.join(s['periods']) or 'non détectées'} # TYPE_CAG : {ty} # CONFIANCE : {s['confidence']}",
        "METADATA": json.dumps(meta, ensure_ascii=False), "RAW_TEXT": s["text_raw"],
    })

name = "20250806_CAG67_ArkeoGis" + ("_ageFer" if iron_only else "") + ".csv"
with open(out / name, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=COLS, delimiter=";", lineterminator="\r\n")
    w.writeheader(); w.writerows(rows)
print(name, len(rows), "lignes ; sans coordonnées:", sorted(missing))
