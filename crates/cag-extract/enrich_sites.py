#!/usr/bin/env python3
"""Enrichit sites.jsonl : bibliographie résolue, artefacts (tags), dates de fouille / publication / site.

Sorties (out/) : bibliography.jsonl, site_references.jsonl, sites_enriched.jsonl
Usage: enrich_sites.py [out_dir] [pdf]
"""
import json, re, sys, unicodedata
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from biblio import parse_all, sigle_dict, structure, norm

out = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
PDF = Path(sys.argv[2] if len(sys.argv) > 2 else "../../RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf")
PERIODES = json.load(open(Path(__file__).parent / "../../data/reference/periodes.json", encoding="utf-8"))["periodes"]

# ------------------------------------------------------------------ bibliographie
bib, sigles, sources_antiques = parse_all(out)
abbr = sigle_dict(sigles)
for e in bib: structure(e, sorted(abbr, key=len, reverse=True))
bib_idx, bib_any = {}, {}
for e in bib:
    bib_idx.setdefault(e["key"], []).append(e)
    ys = re.findall(r"\d{4}[a-z]?", e["year"].lower()) or [e["year"].lower()]
    for a in e["authors"]:
        for y in set(ys) | {e["year"].lower()}:
            bib_any.setdefault(f"{norm(a).split(' ')[0]}|{y}", []).append(e)

# ------------------------------------------------------------------ citations dans les notices
INIT = r"(?:(?:[A-ZÀ-Ý][a-z]{0,2}\.)(?:\s?-?\s?[A-ZÀ-Ý][a-z]{0,2}\.)*)"
PART = r"(?:(?:de|von|van|d’|d'|du|der|le|la)\s?)"
SURN = r"[A-ZÀ-Ý][\wÀ-ÿ’'\-]+(?:\s[A-ZÀ-Ý][\wÀ-ÿ’'\-]+)?"
AUTH = rf"{INIT}\s{PART}?{SURN}"
RE_AUTH = re.compile(rf"(?<![\wÀ-ÿ])((?:{AUTH})(?:\s?(?:,|et|und)\s{AUTH})*),\s?(\d{{4}}[a-z]?)(?![\d\w])")
RE_CONT = re.compile(r"\s*(?:,\s*[^;]*?)?;\s*(\d{4}[a-z]?)(?![\d\w=])")
RE_PAGES = re.compile(r"^(?:,\s*(?:[IVX]+,\s*)?(?:p|pl|fig|col|t)\.?\s*([\d\-–, ]+\d))?")
sig = sorted(abbr, key=len, reverse=True)
EXTRA_J = ["Gallia Préhistoire", "Gallia", "Bilan Scientifique", "Pays d’Alsace", "Revue d’Alsace", "Archéologie médiévale", "Dossiers d’Archéologie"]
JNAMES = sorted({k for k in sig if len(k) >= 3} | set(EXTRA_J), key=len, reverse=True)
RE_JOUR = re.compile(r"(?<![\wÀ-ÿ])(" + "|".join(re.escape(k) for k in JNAMES) + r"|(?:[A-Z]\.){2,}[A-Z]?\.?)(?:,\s*[^;:]{0,30}?)?,\s?(\d{4}[a-z]?)(?![\d\w])")


def surname(a):
    a = re.sub(rf"^{INIT}\s", "", a.strip())
    a = re.sub(rf"^{PART}", "", a)
    return a.strip()


def find_citations(text):
    cits, spans = [], []
    for m in RE_AUTH.finditer(text):
        authors = [surname(x) for x in re.split(r"\s?(?:,|et|und)\s(?=[A-ZÀ-Ý]\.?)", m.group(1))]
        years, end = [m.group(2)], m.end()
        tail = text[end:]
        pg = RE_PAGES.match(tail)
        pages = [pg.group(1)] if pg and pg.group(1) else [None]
        # années supplémentaires du même auteur : « ; 1903b, p. 8 »
        pos = end
        while True:
            c = RE_CONT.match(text, pos)
            if not c: break
            years.append(c.group(1)); pages.append(None); pos = c.end()
        for y, p in zip(years, pages):
            cits.append(dict(kind="auteur", authors=authors, year=y, pages=p, raw=f"{m.group(1)}, {y}"))
        spans.append((m.start(), pos))
    for m in RE_JOUR.finditer(text):
        if any(s <= m.start() < e for s, e in spans): continue
        cits.append(dict(kind="revue", authors=[m.group(1)], year=m.group(2), pages=None, raw=m.group(0)))
        spans.append((m.start(), m.end()))
    return cits, spans


def resolve(c):
    if c["kind"] == "revue":
        return None, abbr.get(c["authors"][0]), []
    first = norm(c["authors"][0]).split(" ")[0] if c["authors"] else ""
    y = c["year"].lower()
    cand = bib_idx.get(f"{first}|{y}", [])
    if not cand: cand = list({e["id"]: e for e in bib_any.get(f"{first}|{y}", [])}.values())
    if not cand and re.search(r"[a-z]$", y) is None:  # année sans lettre : « 1903 » → 1903a ?
        cand = [e for k, v in bib_any.items() if k.startswith(first + "|" + y) for e in v]
        cand = list({e["id"]: e for e in cand}.values())
    if not cand and re.match(r"\d{4}", y):  # « Espérandieu, 1918 » → recueil 1907-1938 (volume de 1918 dans la plage)
        yy = int(y[:4])
        cand = [e for e in bib if e["authors"] and norm(e["authors"][0]).split(" ")[0] == first
                and e["year_first"] and e["year_last"] and e["year_first"] < yy <= e["year_last"]]
    if len(cand) > 1 and len(c["authors"]) > 1:
        want = {norm(a).split(" ")[0] for a in c["authors"]}
        c2 = [e for e in cand if {norm(a) for a in e["authors"]} == want]
        cand = c2 or cand
    if len(cand) == 1: return cand[0], None, []
    return None, None, [e["id"] for e in cand]


# ------------------------------------------------------------------ artefacts
ART = [  # (catégorie, terme, regex)
    ("CERAMIQUE", "tesson", r"\btessons?\b"), ("CERAMIQUE", "ceramique", r"\bcéramiques?\b|\bpoteries?\b"),
    ("CERAMIQUE", "vase", r"\bvases?\b"), ("CERAMIQUE", "urne", r"\burnes?\b"), ("CERAMIQUE", "jarre", r"\bjarres?\b"),
    ("CERAMIQUE", "pot", r"\bpots?\b"), ("CERAMIQUE", "gobelet", r"\bgobelets?\b"), ("CERAMIQUE", "ecuelle", r"\b[ée]cuelles?\b"),
    ("CERAMIQUE", "amphore", r"\bamphores?\b"), ("CERAMIQUE", "sigillee", r"\bsigillées?\b"), ("CERAMIQUE", "assiette", r"\bassiettes?\b"),
    ("CERAMIQUE", "cruche", r"\bcruches?\b"), ("CERAMIQUE", "bol", r"\bbols?\b"), ("CERAMIQUE", "lampe", r"\blampes?\b"),
    ("CERAMIQUE", "coupe", r"\bcoupes?\b"), ("CERAMIQUE", "dolium", r"\bdolia?\b|\bdolium\b"), ("CERAMIQUE", "ceramique-graphitee", r"graphitée?s?"),
    ("TEXTILE", "fusaiole", r"\bfusa[iï]oles?\b"), ("TEXTILE", "peson", r"\bpesons?\b"),
    ("PARURE", "fibule", r"\bfibules?\b"), ("PARURE", "bracelet", r"\bbracelets?\b"), ("PARURE", "torque", r"\btorques?\b|\btorc\b"),
    ("PARURE", "anneau", r"\banneaux?\b"), ("PARURE", "perle", r"\bperles?\b"), ("PARURE", "epingle", r"\b[ée]pingles?\b"),
    ("PARURE", "boucle", r"\bboucles?\b|\bplaques?-boucles?\b"), ("PARURE", "bague", r"\bbagues?\b"), ("PARURE", "pendentif", r"\bpendentifs?\b|\bpendeloques?\b"),
    ("PARURE", "agrafe", r"\bagrafes?\b"), ("PARURE", "parure", r"\bparures?\b"), ("PARURE", "collier", r"\bcolliers?\b"),
    ("ARMEMENT", "epee", r"\b[ée]p[ée]es?\b"), ("ARMEMENT", "lance", r"\blances?\b|\bjavelots?\b"), ("ARMEMENT", "poignard", r"\bpoignards?\b"),
    ("ARMEMENT", "scramasaxe", r"\bscramasaxes?\b"), ("ARMEMENT", "bouclier", r"\bboucliers?\b|\bumbo\b"), ("ARMEMENT", "casque", r"\bcasques?\b"),
    ("ARMEMENT", "fleche", r"\bfl[èe]ches?\b|\bpointes? de fl"), ("ARMEMENT", "arme", r"\barmes?\b|\barmement\b"), ("ARMEMENT", "fourreau", r"\bfourreaux?\b"),
    ("OUTIL", "hache", r"\bhaches?\b"), ("OUTIL", "rasoir", r"\brasoirs?\b"), ("OUTIL", "couteau", r"\bcouteaux?\b"),
    ("OUTIL", "meule", r"\bmeules?\b|\bmeunier\b"), ("OUTIL", "faucille", r"\bfaucilles?\b"), ("OUTIL", "ciseau", r"\bciseaux?\b"),
    ("OUTIL", "lime", r"\blimes?\b|\bpoin[çc]ons?\b|\bburins?\b"), ("OUTIL", "clef", r"\bcl[ée]s?\b|\bclefs?\b"), ("OUTIL", "outil", r"\boutils?\b|\boutillage\b"),
    ("OUTIL", "molette", r"\bmolettes?\b|\bbroyeurs?\b"),
    ("MONNAIE", "monnaie", r"\bmonnaies?\b|\bdeniers?\b|\bsesterces?\b|\bpotins?\b|\bstat[èe]res?\b|\bmonétaire\b"),
    ("LITHIQUE", "silex", r"\bsilex\b|\blithique\b|\béclats?\b|\bgrattoirs?\b|\bpointes? de silex"), ("LITHIQUE", "hache-polie", r"hache polie|haches polies"),
    ("VERRE", "verre", r"\bverres?\b|\bverrerie\b"),
    ("OS", "ossement", r"\bossements?\b|\bos\b|\bsquelettes?\b|\bcrânes?\b"), ("OS", "bois-de-cerf", r"bois de cerf|\bandouillers?\b"),
    ("CONSTRUCTION", "tuile", r"\btuiles?\b|\btegulae?\b|\bimbrices?\b"), ("CONSTRUCTION", "brique", r"\bbriques?\b"),
    ("CONSTRUCTION", "torchis", r"\btorchis\b|\benduits?\b|\bmortiers?\b"),
    ("CONSTRUCTION", "bloc-architecture", r"blocs? d.architecture|\bchapiteaux?\b|\bcolonnes?\b|\bpilastres?\b"),
    ("SCULPTURE_EPIGRAPHIE", "stele", r"\bst[èe]les?\b"), ("SCULPTURE_EPIGRAPHIE", "bas-relief", r"bas-reliefs?|\breliefs?\b"),
    ("SCULPTURE_EPIGRAPHIE", "inscription", r"\binscriptions?\b|\b[ée]pigraphes?\b|\bgraffites?\b|\bestampilles?\b"),
    ("SCULPTURE_EPIGRAPHIE", "statue", r"\bstatues?\b|\bstatuettes?\b"), ("SCULPTURE_EPIGRAPHIE", "autel", r"\bautels?\b"),
    ("SCULPTURE_EPIGRAPHIE", "sarcophage", r"\bsarcophages?\b"),
    ("METALLURGIE", "scorie", r"\bscories?\b|\bminerai\b|\bcreusets?\b|\bforges?\b"),
    ("TRANSPORT", "char", r"\bchars?\b|\broues?\b"), ("TRANSPORT", "mors", r"\bmors\b|\béperons?\b"),
    ("MOBILIER_FUNERAIRE", "offrande", r"\boffrandes?\b|\bdépôt funéraire\b|\bmobilier funéraire\b"),
    ("MATERIAU", "bronze", r"(?<!du )(?<!Du )(?<!âge )\bbronze\b(?! (?:final|moyen|ancien))"), ("MATERIAU", "fer", r"\ben fer\b|\bde fer\b|\bfer de (?:lance|hache|fl)"), ("MATERIAU", "or", r"\ben or\b|\banneau d.or\b"),
    ("MATERIAU", "argent", r"\ben argent\b"), ("MATERIAU", "plomb", r"\bplomb\b"), ("MATERIAU", "ambre", r"\bambre\b"),
    ("MATERIAU", "lignite", r"\blignite\b|\bschiste bitumineux\b"), ("MATERIAU", "corail", r"\bcorail\b"), ("MATERIAU", "terre-cuite", r"terre cuite"),
    ("MATERIAU", "gres", r"\bgrès\b"), ("MATERIAU", "calcaire", r"\bcalcaire\b"), ("MATERIAU", "os-ouvre", r"\ben os\b|\bivoire\b"),
]
ART_RE = [(c, t, re.compile(r, re.I)) for c, t, r in ART]


def artefacts(text):
    tags = {}
    for c, t, r in ART_RE:
        n = len(r.findall(text))
        if n: tags[f"{c}/{t}"] = n
    return tags


# ------------------------------------------------------------------ dates
# Principe : aucune date n'est déduite ni convertie. Seules sont reprises les dates écrites dans le texte.
YEAR = re.compile(r"(?<![\d.,]\d)(?<!n° )\b(1[789]\d\d|20[01]\d)\b(?!\s?\d)")
EVENT = re.compile(r"fouill|découv|mis? au jour|mises? au jour|dégag|travaux|sondage|prospect|observ|repér|signal|trouv|exhum|recueill|extraction|sauvetage|diagnostic|creusement|construction|lotissement|défonc", re.I)
LABELS = re.compile(
    r"(?<![\wÀ-ÿ])(?:hallstatt(?:\s+(?:ancien|moyen|final|récent|[CD]\s?[123]?(?:\s?[-/]\s?[CD]?\s?[123])?))?|ha\s?[CD]\s?[123]?|"
    r"la tène(?:\s+(?:ancienne|moyenne|finale|[A-D]\s?[12]?(?:\s?[-/]\s?[A-D]?\s?[12]?)?))?|"
    r"bronze\s+(?:final|moyen|ancien)(?:\s+(?:I{1,3}[ab]?))?|"
    r"âge du (?:fer|bronze)|néolithique|paléolithique|mésolithique|protohistoire|gallo-romain(?:e|s)?(?:\s+(?:précoce|tardif|tardive))?|"
    r"époque (?:romaine|mérovingienne|carolingienne)|haut moyen[ -]âge|haut moyen age|mérovingien(?:ne)?s?|bas-empire|haut-empire)(?![\wÀ-ÿ])", re.I)
SIECLE = re.compile(r"\b([IVX]{1,5})e(?:\s?(?:et|-|à)\s?([IVX]{1,5})e)?\s+siècle(?:\s(?:av\.|apr\.)\s?J\.-?C\.?)?", re.I)
ROM = {"I": 1, "V": 5, "X": 10}
ABS = re.compile(r"\b(?:vers\s+)?(\d{1,4})(?:\s*(?:à|-|et)\s*(\d{1,4}))?\s+(av|apr)\.\s?J\.-?C\.?", re.I)


def rom2int(t):
    v, prev = 0, 0
    for ch in reversed(t.upper()):
        x = ROM.get(ch, 0)
        v += -x if x < prev else x
        prev = max(prev, x)
    return v


def site_dates(text):
    """Libellés de datation tels qu'écrits + bornes numériques uniquement si le texte les donne (« 707 av. J.-C. »)."""
    labels = [m.group(0).strip() for m in LABELS.finditer(text)]
    for m in SIECLE.finditer(text):
        if rom2int(m.group(1)) <= 15:  # XVIe siècle et suivants = époque moderne, hors datation de site
            labels.append(m.group(0).strip())
    years = []
    for m in ABS.finditer(text):
        sign = -1 if m.group(3).lower() == "av" else 1
        years += [sign * int(g) for g in m.groups()[:2] if g]
    return list(dict.fromkeys(labels)), years


def fouille_years(narrative):
    """Années explicitement associées à une découverte/fouille/travaux (même phrase, ≤ 150 caractères)."""
    out = []
    for m in YEAR.finditer(narrative):
        ctx = narrative[max(0, m.start() - 150): m.end() + 150]
        ctx = re.split(r"(?<=[a-zéè\)])\.\s+(?=[A-ZÀ-Ý])", ctx)
        sent = next((c for c in ctx if m.group(0) in c), "")
        if EVENT.search(sent): out.append(int(m.group(0)))
    return sorted(set(out))


# ------------------------------------------------------------------ traitement
sites = [json.loads(l) for l in open(out / "sites.jsonl", encoding="utf-8")]
enriched, refs_out = [], []
stats = Counter()
for s in sites:
    text = s["text"]
    cits, spans = find_citations(text)
    narr = list(text)
    for a, b in spans:
        for i in range(a, b): narr[i] = " "
    narrative = "".join(narr)
    refs = []
    for c in cits:
        e, ab, cands = resolve(c)
        refs.append(dict(site_id=s["id"], kind=c["kind"], authors=c["authors"], year=c["year"], pages=c["pages"], raw=c["raw"],
                         bib_id=e["id"] if e else None, bib_candidates=cands, citation=e["citation"] if e else (f"{c['authors'][0]} = {ab}" if ab else (c["authors"][0] if c["kind"] == "revue" else None))))
        stats["refs"] += 1; stats["refs_resolues"] += bool(e or ab)
    refs_out += refs
    pub_years = sorted({int(re.match(r"\d{4}", r["year"]).group(0)) for r in refs if re.match(r"\d{4}", r["year"])})
    pub_years = [y for y in pub_years if 1500 <= y <= 2001]
    fy = fouille_years(narrative)
    labels, abs_years = site_dates(narrative)
    d0, d1 = (min(abs_years), max(abs_years)) if abs_years else (None, None)
    dtxt, src = (" ; ".join(labels), "texte") if labels else ("", "aucune")
    tags = artefacts(narrative)
    enriched.append(dict(
        id=s["id"],
        references=[r["citation"] or r["raw"] for r in refs], reference_ids=sorted({r["bib_id"] for r in refs if r["bib_id"]}),
        n_refs=len(refs), n_refs_resolues=sum(1 for r in refs if r["citation"]),
        date_debut_fouille=fy[0] if fy else None, annees_fouille=fy,
        date_publication_premiere=pub_years[0] if pub_years else None, date_publication_derniere=pub_years[-1] if pub_years else None,
        date_site_texte=dtxt, date_site_debut=d0, date_site_fin=d1, date_site_source=src,
        artefacts=tags))
    stats["avec_fouille"] += bool(fy); stats["avec_date_site_numerique"] += d0 is not None; stats["avec_publi"] += bool(pub_years); stats["avec_date_site_texte"] += src == "texte"
    stats["avec_artefacts"] += bool(tags)

# --- bibliographie : fichiers de liaison
from collections import defaultdict
cit_by_bib = defaultdict(list)
for r in refs_out:
    if r["bib_id"]: cit_by_bib[r["bib_id"]].append(r)
BIB_FIELDS = ["id", "section", "authors_raw", "authors", "year", "year_first", "year_last", "year_letter", "a_paraitre", "anonyme", "title",
              "in_source", "journal_sigle", "volume", "in_book_editor", "pages", "n_pages", "text", "citation", "key", "page"]
with open(out / "bibliography.jsonl", "w", encoding="utf-8") as f:
    for e in bib:
        rec = {k: e.get(k) for k in BIB_FIELDS}
        cits = cit_by_bib.get(e["id"], [])
        rec["n_citations"] = len(cits)
        rec["site_ids"] = sorted({c["site_id"] for c in cits})
        rec["commune_ids"] = sorted({c["site_id"][:6] for c in cits})
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")
with open(out / "bibliography_sigles.jsonl", "w", encoding="utf-8") as f:
    for e in sigles: f.write(json.dumps(e, ensure_ascii=False) + "\n")
with open(out / "bibliography_sources_antiques.jsonl", "w", encoding="utf-8") as f:
    for e in sources_antiques: f.write(json.dumps({k: e[k] for k in ("id", "authors_raw", "text", "page")}, ensure_ascii=False) + "\n")
unres = defaultdict(lambda: {"n": 0, "sites": []})
for r in refs_out:
    if r["kind"] == "auteur" and not r["bib_id"]:
        k = f"{', '.join(r['authors'])} {r['year']}"
        unres[k]["n"] += 1; unres[k]["sites"].append(r["site_id"])
        unres[k]["candidats"] = r["bib_candidates"]
with open(out / "bibliography_unresolved.jsonl", "w", encoding="utf-8") as f:
    for k, v in sorted(unres.items(), key=lambda kv: -kv[1]["n"]):
        f.write(json.dumps({"citation": k, "n_citations": v["n"], "n_sites": len(set(v["sites"])), "sites": sorted(set(v["sites"]))[:10],
                            "candidats": v.get("candidats", [])}, ensure_ascii=False) + "\n")
with open(out / "site_references.jsonl", "w", encoding="utf-8") as f:
    for r in refs_out: f.write(json.dumps(r, ensure_ascii=False) + "\n")
with open(out / "sites_enriched.jsonl", "w", encoding="utf-8") as f:
    for e in enriched: f.write(json.dumps(e, ensure_ascii=False) + "\n")
print("bibliographie:", len(bib), "entrées ;", len(abbr), "sigles")
print({k: v for k, v in stats.items()}, "sur", len(sites), "sites")
print("tags les plus fréquents:", Counter(t for e in enriched for t in e["artefacts"]).most_common(25))
