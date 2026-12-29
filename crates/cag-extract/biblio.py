"""Bibliographie du CAG 67/1 (pages 7-79) : sigles de revues, sources antiques, références modernes.

Lit `out/lines.jsonl` (lignes brutes avec colonne, hauteur et coordonnées, produites par cag-extract) :
un nouveau paragraphe commence quand l'interligne dépasse 4 pt ; les entrées commencent par `AAAA[a] =`.
"""
import json, re, unicodedata
from pathlib import Path


def norm(s):
    s = unicodedata.normalize("NFD", str(s).lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


YEAR = r"(?:\d\s?){4}(?:\s?-\s?(?:\d\s?){2,4})?[a-z]?(?:\s?,\s?(?:\d\s?){4}[a-z]?)*|s\. ?d\.|à par\.|C\.I\.L\.,\s?[IVX]+"
ENTRY = re.compile(rf"^(?:(Anonyme|A\s?nonyme|Collectifs?|Collectif)\s+)?({YEAR})\s*=\s*(.*)$")
SKIP = re.compile(r"^(N\.B\. : En bibliographie annexe.*|des documents \(rapports de fouille.*|Bibliographie|Bibiliographie|Bibliographie annexe|Abréviations et sigles|Rapports de fouilles.*|conservés à Strasbourg.*|"
                  r"Sources littéraires antiques et médiévales)$")
FIRST_BIB_PAGE, LAST_BIB_PAGE = 11, 79


def _lines(out):
    L = [json.loads(l) for l in open(Path(out) / "lines.jsonl", encoding="utf-8")]
    res, prev = [], None
    for x in L:
        if x["kind"] != "front" or not (7 <= x["page"] <= LAST_BIB_PAGE):
            continue
        same = prev and prev["page"] == x["page"] and prev["column"] == x["column"]
        x["new_par"] = (not same) or (x["y0"] - prev["y1"] > 4.0)
        prev = x
        res.append(x)
    return res


def clean_year(y):
    y = re.sub(r"\s+", "", y)
    return y


def parse_all(out):
    """Retourne (entries, sigles, sources_antiques)."""
    L = _lines(out)
    sigles, entries, sources = [], [], []
    # --- sigles / abréviations : pages 7 à la rubrique « Sources littéraires »
    cut = next((i for i, x in enumerate(L) if x["text"].startswith("Sources littéraires antiques")), len(L))
    cur = None
    for x in L[:cut]:
        t = x["text"].strip()
        if SKIP.match(t): continue
        if x["new_par"] or cur is None or (re.match(r"^(?!Devient)[A-Z][\w\.\- ’']{1,45}\s:\s", t) and not t.startswith(("Devient", "Cf."))):
            if cur: sigles.append(cur)
            cur = dict(text=t, page=x["page"])
        else:
            cur["text"] += " " + t
    if cur: sigles.append(cur)
    out_s = []
    for s in sigles:
        t = s["text"]
        m = re.match(r"^(.{2,50}?)\s:\s(.+)$", t)
        out_s.append(dict(sigle=m.group(1).strip() if m else re.split(r"[,(]", t)[0].strip(), titre=(m.group(2) if m else t).strip(), page=s["page"], avec_sigle=bool(m), texte=t))
    # --- bibliographie : à partir de « Sources littéraires » (p. 11) jusqu'à la fin
    rest = L[cut:]
    header, cur, i = None, None, 0
    hdr_re = re.compile(r"^[A-ZÀ-Ý][^=]{1,110}[,\.]?$")

    def next_entry(j):
        return j + 1 < len(rest) and bool(ENTRY.match(rest[j + 1]["text"].strip()))

    def close():
        nonlocal cur
        if cur:
            (sources if cur["kind"] == "source" else entries).append(cur)
        cur = None

    for j, x in enumerate(rest):
        t = x["text"].strip()
        if SKIP.match(t): continue
        m = ENTRY.match(t)
        if m:
            close()
            inline = m.group(1)
            hdr = ("Anonyme" if re.match(r"A\s?nonyme", inline or "") else "Collectif") if inline else header
            cur = dict(kind="biblio", header=hdr, year=clean_year(m.group(2)), text=m.group(3), page=x["page"])
            continue
        is_hdr = (x["new_par"] and hdr_re.match(t) and not re.search(r"\d", t) and len(t) < 100 and ":" not in t
                  and (t.endswith((",", ".")) or t.endswith(("(éd.)", "(dir.)", "(coll.)")))
                  and (re.search(r"\b[A-ZÀ-Ý][a-zà-ÿ]?\.", t) or len(t.split()) <= 4)
                  and not t.startswith(("Fig", "Tableau")))
        if is_hdr:
            if next_entry(j):
                close(); header = t.rstrip(",")
                continue
            close()
            cur = dict(kind="source", header=t.rstrip(","), year="", text="", page=x["page"])
            continue
        if cur is not None:
            cur["text"] += " " + t
    close()
    # --- identifiants et champs dérivés
    for k, e in enumerate(entries):
        e["id"] = f"B{k:04d}"
        e["section"] = "annexe_rapports" if e["page"] >= 71 else "bibliographie"
        e["text"] = e["text"].strip()
        hdr = e["header"] or ""
        e["authors_raw"] = hdr
        e["authors"] = [a for a in surnames(hdr)]
        e["key"] = f"{norm(e['authors'][0]) if e['authors'] else '?'}|{e['year'].lower()}"
        e["citation"] = f"{hdr} {e['year']} = {e['text']}".strip()
    for k, e in enumerate(sources):
        e["id"] = f"S{k:03d}"
        e["text"] = e["text"].strip()
        e["authors_raw"] = e["header"]
    return entries, out_s, sources


def surnames(header):
    out = []
    for part in re.split(r",\s*(?=[A-ZÀ-Ý])", re.sub(r"\(dir\.\)|\(coll\.\)", "", header.strip().rstrip(".,"))):
        toks = part.split()
        if toks:
            out.append(toks[0].strip(",."))
    return out


def sigle_dict(sigles):
    """Sigles (`C.A.A.A.H.`) et titres de revues cités par leur nom (`Alsatia`, `Gallia`) -> description."""
    d = {}
    for s in sigles:
        k = s["sigle"].strip()
        if not k or re.fullmatch(r"\d+", k) or len(k) > 60: continue
        if s["avec_sigle"] or (3 <= len(k) <= 45 and k[0].isupper()):
            d.setdefault(k, s["titre"])
    return d


# -------------------------------------------------------------------- champs structurés
YEAR_RE = re.compile(r"(\d{4})")


def structure(entry, sigle_keys):
    t = entry["text"]
    y = entry["year"]
    ys = [int(v) for v in YEAR_RE.findall(y)]
    entry["year_first"] = ys[0] if ys else None
    entry["year_last"] = ys[-1] if ys else None
    m = re.search(r"([a-z])$", y)
    entry["year_letter"] = m.group(1) if m else ""
    entry["a_paraitre"] = y.startswith("à par") or "à paraître" in t
    m = re.search(r"\sdans\s(.+)$", t)
    entry["in_source"] = m.group(1).strip() if m else ""
    entry["title"] = (t[: m.start()] if m else re.split(r",\s(?=[A-ZÀ-Ý][^,]{2,40},\s)", t, 1)[0]).strip().rstrip(",")
    pages = re.findall(r"\bpp?\.\s?([\d\-–][\d\-–, et]*\d)", t)
    entry["pages"] = pages[-1] if pages else ""
    m = re.search(r"(?<![\w\.])(\d{1,4})\s+p\.(?!\s?\d)", t)
    entry["n_pages"] = int(m.group(1)) if m else None
    sig = next((k for k in sigle_keys if k and re.search(r"(?<![\wÀ-ÿ])" + re.escape(k) + r"(?![\wÀ-ÿ])", entry["in_source"])), "")
    entry["journal_sigle"] = sig
    m = re.search(re.escape(sig) + r",\s*([IVXLC\d]+(?:[\-–][\dIVXLC]+)?(?:\s?[a-z]?))\s*,", entry["in_source"]) if sig else None
    entry["volume"] = m.group(1).strip() if m else ""
    m = re.search(r"dans\s+([A-ZÀ-Ý][\wÀ-ÿ’'\-]+(?:\s[A-Z][\.\-A-Z]*)+)\s*\((?:dir|coll)\.\)", t)
    entry["in_book_editor"] = m.group(1).strip() if m else ""
    entry["anonyme"] = (entry["header"] or "").startswith(("Anonyme", "Collectif"))
    return entry
