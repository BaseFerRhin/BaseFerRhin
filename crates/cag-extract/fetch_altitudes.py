#!/usr/bin/env python3
"""Altitude (m) des points du CAG et des centres de communes, via le service d'altimétrie de l'IGN (RGE ALTI).

Sortie : out/altitudes_ign.json  { "lon,lat": z }  (mise en cache, relançable)
Source : https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json  (ressource ign_rge_alti_wld)
Usage: fetch_altitudes.py [out_dir]
"""
import csv, json, ssl, sys, time, urllib.request
from pathlib import Path

out = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
cache_path = out / "altitudes_ign.json"
cache = json.load(open(cache_path)) if cache_path.exists() else {}
ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE

pts = set()
for f in ("20250806_CAG67_ArkeoGis.csv",):
    for r in csv.DictReader(open(out / f, encoding="utf-8", newline=""), delimiter=";"):
        if r["LONGITUDE"] and r["LATITUDE"]:
            pts.add((round(float(r["LONGITUDE"]), 5), round(float(r["LATITUDE"]), 5)))
old = out / "old_sites_points.json"  # sites de l'application avant ajout du CAG (export node de la base)
if old.exists():
    for r in json.load(open(old, encoding="utf-8")):
        pts.add((round(r["longitude"], 5), round(r["latitude"], 5)))
api = out / "communes_geo_api.json"
if api.exists():
    for c in json.load(open(api, encoding="utf-8")):
        lon, lat = c["centre"]["coordinates"]; pts.add((round(lon, 5), round(lat, 5)))
todo = [p for p in sorted(pts) if f"{p[0]},{p[1]}" not in cache]
print(len(pts), "points distincts ;", len(todo), "à interroger")
B = 100
for i in range(0, len(todo), B):
    chunk = todo[i:i + B]
    url = ("https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=" + "|".join(str(p[0]) for p in chunk)
           + "&lat=" + "|".join(str(p[1]) for p in chunk) + "&resource=ign_rge_alti_wld&zonly=true")
    for attempt in range(4):
        try:
            res = json.load(urllib.request.urlopen(url, context=ctx, timeout=60))
            break
        except Exception as e:
            time.sleep(2 * (attempt + 1)); res = None
    if not res: print("échec lot", i); continue
    for p, z in zip(chunk, res["elevations"]):
        cache[f"{p[0]},{p[1]}"] = None if z is None or z <= -9999 else round(float(z), 1)
    json.dump(cache, open(cache_path, "w"))
    print(i + len(chunk), "/", len(todo))
print("altitudes obtenues :", sum(v is not None for v in cache.values()), "sur", len(cache))
