#!/usr/bin/env python3
"""article-methode.md -> .tex, .pdf, .docx. Requiert pandoc et tectonic.

Dans le texte, `fiche:<identifiant>` et `depot:<chemin>` deviennent des liens GitHub.
Une fiche ou un fichier introuvable arrête la construction.
"""
import csv, re, subprocess, tempfile
from pathlib import Path
from urllib.parse import quote

ICI = Path(__file__).resolve().parent
RACINE = ICI.parents[1]
DEPOT = "https://github.com/BaseFerRhin/BaseFerRhin"

csv.field_size_limit(10**7)
with open(RACINE / "fiches/donnees/fiches.csv", encoding="utf-8") as f:
    fiches = {r["id"]: r for r in csv.DictReader(f)}
cites = []
NOMS = {
    "cag67": "CAG 67/1",
    "patriarche": "Patriarche",
    "ea_fr": "ea_fr (Patriarche)",
    "alsace_bale": "Alsace-Bâle",
    "proto_alsace": "BdD Proto Alsace",
    "necropoles": "Nécropoles BF IIIb – Ha D3",
    "silos": "Inhumations en silos",
    "tombes_riches": "Habitats et tombes riches",
    "mobilier_sepult": "Mobilier des sépultures",
    "tombes_afeaf24": "BDD funéraire AFEAF 2024",
    "afeaf_2026": "AFEAF 2026",
    "adab_2011": "ADAB 2011 (Bade)",
    "loup_bernard": "Loup-Bernard (Bade-Wurtemberg)",
}

def lien(m):
    genre, cible = (m[1], m[2]) if m[1] else (m[3], m[4])
    if genre == "fiche":
        if cible not in cites:
            cites.append(cible)
        return f"({fiches[cible]['fiche']})"
    if cible == "issues":
        return f"({DEPOT}/issues)"
    chemin = cible.partition("#")[0]
    if not (RACINE / chemin).exists():
        raise SystemExit(f"fichier introuvable : {chemin}")
    return f"({DEPOT}/blob/V2/{quote(cible, safe='/#')})"

texte = (ICI / "article-methode.md").read_text(encoding="utf-8")
texte = re.sub(r"\(<(fiche|depot):([^>]+)>\)|\((fiche|depot):([^)\s]+)\)", lien, texte)
# espaces insécables : guillemets, pourcentages, milliers, mètres
texte = texte.replace("« ", "«\u00a0").replace(" »", "\u00a0»").replace(" %", "\u00a0%")
texte = re.sub(r"(?<=\d) (?=\d{3}\b(?! \d{4})|m\b)", "\u00a0", texte)
texte += "\n```{=latex}\n\\needspace{10\\baselineskip}\n```\n\n# Fiches citées {-}\n\nL'adresse complète est donnée pour la lecture sur papier.\n\n```{=latex}\n\\begingroup\\footnotesize\n```\n\n"
for i in cites:
    r = fiches[i]
    texte += f"- {r['commune'].title()}, {NOMS[r['source']]} : <{r['fiche']}>\n"
texte += "\n```{=latex}\n\\endgroup\n```\n"

with tempfile.TemporaryDirectory() as d:
    src = Path(d) / "a.md"
    src.write_text(texte, encoding="utf-8")
    base = ["pandoc", str(src), "-s", "--number-sections"]
    tex = ["-V", "documentclass=article", "-V", "papersize=a4", "-V", "fontsize=11pt", "-V", "geometry:margin=2.5cm",
           "-V", "colorlinks=true", "-V", "linkcolor=black", "-V", "urlcolor=[HTML]{8A3B12}", "-H", str(ICI / "entete.tex")]
    subprocess.run(base + tex + ["-o", str(ICI / "article-methode.tex")], check=True)
    subprocess.run(base + ["-o", str(ICI / "article-methode.docx")], check=True)
subprocess.run(["tectonic", "--keep-logs", "--outdir", str(ICI), str(ICI / "article-methode.tex")], check=True)
journal = ICI / "article-methode.log"
for l in journal.read_text(errors="replace").splitlines():
    if l.startswith(("Overfull", "Missing character")):
        print(l)
journal.unlink()
print(f"{len(cites)} fiches citées")
