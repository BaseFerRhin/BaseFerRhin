"""CAG source extraction: CAG 68 via antiword, CAG 67 via resumable OCR.

Both extractions degrade gracefully when the system tool is missing — the
verification run then marks the reference unavailable and continues.
"""

from __future__ import annotations

import logging
import re
import shutil
import subprocess
from pathlib import Path
from typing import Optional

from src.domain.models.raw_record import RawRecord
from src.infrastructure.extractors.cag_notice_extractor import CAGNoticeExtractor

from .crosscheck import normalize_name
from .metadata import enrich_notice

logger = logging.getLogger(__name__)

RAWDATA_DIRNAME = "GrosFichiers - Béhague"
CAG67_PDF = "CAG Bas-Rhin.pdf"
CAG68_TEXTE = "cag_68_texte.doc"
OCR_DPI = 300
OCR_LANGS = "fra+deu"


def rawdata_dir(project_root: Path) -> Path:
    return project_root / "RawData" / RAWDATA_DIRNAME


def run_antiword(doc_path: Path) -> Optional[str]:
    """Return the plain text of a .doc via antiword, or None if unavailable."""
    if shutil.which("antiword") is None:
        logger.warning("antiword absent — CAG 68 indisponible")
        return None
    try:
        proc = subprocess.run(
            ["antiword", "-m", "UTF-8.txt", str(doc_path)],
            capture_output=True,
            text=True,
            timeout=120,
        )
    except (subprocess.SubprocessError, OSError) as exc:
        logger.warning("antiword a échoué sur %s: %s", doc_path.name, exc)
        return None
    if proc.returncode != 0:
        logger.warning("antiword code %d sur %s", proc.returncode, doc_path.name)
        return None
    return proc.stdout


def extract_cag68_notices(project_root: Path) -> list[RawRecord]:
    """Parse CAG 68 (Haut-Rhin) text into notices via CAGNoticeExtractor."""
    doc = rawdata_dir(project_root) / CAG68_TEXTE
    text = run_antiword(doc)
    if text is None:
        return []
    extractor = CAGNoticeExtractor(source_label="cag_68")
    return extractor.extract_from_text(text, str(doc))


def cag67_page_count(pdf_path: Path) -> int:
    """Number of pages of the scanned PDF via pdfinfo (0 if unavailable)."""
    if shutil.which("pdfinfo") is None:
        return 0
    try:
        proc = subprocess.run(
            ["pdfinfo", str(pdf_path)], capture_output=True, text=True, timeout=60
        )
    except (subprocess.SubprocessError, OSError):
        return 0
    for line in proc.stdout.splitlines():
        if line.startswith("Pages:"):
            try:
                return int(line.split(":", 1)[1].strip())
            except ValueError:
                return 0
    return 0


def ocr_cag67(
    pdf_path: Path,
    cache_dir: Path,
    dpi: int = OCR_DPI,
    langs: str = OCR_LANGS,
) -> dict[int, Optional[Path]]:
    """OCR the scanned CAG 67 page by page into a resumable text cache.

    Pages already cached are skipped; the job can run in the background and be
    interrupted without loss. Returns {page_number: cached_txt_or_None}.
    """
    if shutil.which("pdftoppm") is None or shutil.which("tesseract") is None:
        logger.warning("pdftoppm/tesseract absents — CAG 67 indisponible")
        return {}
    n_pages = cag67_page_count(pdf_path)
    if n_pages == 0:
        return {}
    cache_dir.mkdir(parents=True, exist_ok=True)

    results: dict[int, Optional[Path]] = {}
    for page in range(1, n_pages + 1):
        txt = cache_dir / f"page_{page:04d}.txt"
        if txt.exists():
            results[page] = txt
            continue
        prefix = cache_dir / f"tmp_page_{page:04d}"
        try:
            subprocess.run(
                ["pdftoppm", "-f", str(page), "-l", str(page), "-r", str(dpi),
                 "-png", str(pdf_path), str(prefix)],
                capture_output=True, timeout=120, check=True,
            )
            pngs = sorted(cache_dir.glob(f"tmp_page_{page:04d}*.png"))
            if not pngs:
                results[page] = None
                continue
            subprocess.run(
                ["tesseract", str(pngs[0]), str(txt.with_suffix("")), "-l", langs],
                capture_output=True, timeout=300, check=True,
            )
            for png in pngs:
                png.unlink(missing_ok=True)
            results[page] = txt if txt.exists() else None
        except (subprocess.SubprocessError, OSError) as exc:
            logger.warning("OCR page %d échouée: %s", page, exc)
            results[page] = None
    return results


CAG67_OCR_DIRNAME = "cag67_ocr"

# OCR artifacts to strip from the concatenated CAG 67 text.
_CAG67_PAGE_HEADER_RE = re.compile(r"^CAG 67/1\s*$", re.MULTILINE)
_CAG67_PAGE_NUM_RE = re.compile(r"^\d{1,4}\s*$", re.MULTILINE)
_CAG67_INDEX_RE = re.compile(r"^Index des communes\s*$", re.MULTILINE)
# Commune header: "001 - Achenheim (603 ha : alt. de 145 à 190 m)".
# The name stops at "(" or "." or end of line; index entries share the format
# but are cut away by _CAG67_INDEX_RE before parsing.
_CAG67_COMMUNE_RE = re.compile(
    r"^(\d{3})\s*-\s*([A-ZÀ-Ý][A-Za-zÀ-ÿ' -]+?)(?=\s*[\.(]|$)", re.MULTILINE
)
# Paragraph marker, two OCR-observed formats: "1* (001)" / "6* (007)"
# (numbered with asterisk) and "(004)" (bare code). Group 1 is optional.
_CAG67_PARA_RE = re.compile(
    r"^(?:([0-9]+)\s*\*?\s*)?\((\d{3})\)\s*", re.MULTILINE
)
# Lieu-dit phrase: "Au lieu-dit Ziegelhof", "Aux lieux-dits Bei der Mühle, …".
_CAG67_LIEU_DIT_RE = re.compile(r"[Aa]ux?\s+lieux?-dits?\s+([^.;(]+)")


def _clean_cag67_text(text: str) -> str:
    """Strip page artifacts and rejoin words broken by OCR hyphenation."""
    text = _CAG67_PAGE_HEADER_RE.sub("", text)
    text = _CAG67_PAGE_NUM_RE.sub("", text)
    cut = _CAG67_INDEX_RE.search(text)
    if cut:
        text = text[: cut.start()]
    lines = text.splitlines()
    joined: list[str] = []
    for line in lines:
        # Rejoin "ter-" + "rasse" (letter before the hyphen, lowercase next
        # line); keeps date ranges like "1916-" intact.
        if (
            joined
            and joined[-1].endswith("-")
            and re.search(r"[A-Za-zÀ-ÿ]-$", joined[-1])
            and line[:1].islower()
        ):
            joined[-1] = joined[-1][:-1] + line
        else:
            joined.append(line)
    return "\n".join(joined)


def extract_cag67_notices(project_root: Path) -> list[RawRecord]:
    """Parse the CAG 67 (Bas-Rhin) OCR text cache into notice records.

    Returns [] when the OCR cache is absent (run the OCR first). Each record
    is one numbered paragraph ("N* (NNN)") of a commune notice, with the
    lieu-dit phrase and the full (cleaned) paragraph text.
    """
    cache_dir = project_root / "data" / "processed" / CAG67_OCR_DIRNAME
    pages = sorted(cache_dir.glob("page_*.txt"))
    if not pages:
        logger.warning("OCR CAG 67 absent (%s) — notices indisponibles", cache_dir)
        return []

    raw = "".join(
        p.read_text(encoding="utf-8", errors="replace") + "\n" for p in pages
    )
    text = _clean_cag67_text(raw)

    records: list[RawRecord] = []
    communes = list(_CAG67_COMMUNE_RE.finditer(text))
    for i, m in enumerate(communes):
        commune_id, commune_name = m.group(1), m.group(2).strip()
        start = m.end()
        end = communes[i + 1].start() if i + 1 < len(communes) else len(text)
        section = text[start:end]

        paras = list(_CAG67_PARA_RE.finditer(section))
        for j, pm in enumerate(paras):
            para_num, notice_code = pm.group(1), pm.group(2)
            p_start = pm.end()
            p_end = paras[j + 1].start() if j + 1 < len(paras) else len(section)
            para_text = section[p_start:p_end].strip()
            if not para_text:
                continue

            lieu_m = _CAG67_LIEU_DIT_RE.search(para_text)
            lieu_dit = None
            if lieu_m:
                # Collapse OCR line breaks inside the phrase.
                phrase = " ".join(lieu_m.group(1).split()).rstrip(",")
                # First element of a "Aux lieux-dits A, B et C" list.
                lieu_dit = phrase.split(",")[0].strip()

            meta = enrich_notice(para_text, commune_name, f"{notice_code}")
            records.append(
                RawRecord(
                    raw_text=para_text[:500],
                    commune=commune_name,
                    type_mention=" / ".join(meta["natures"]) or None,
                    periode_mention=" / ".join(meta["periods"]) or None,
                    latitude_raw=None,
                    longitude_raw=None,
                    source_path=str(cache_dir),
                    page_number=None,
                    extraction_method="cag_notice_cag_67",
                    extra={
                        "cag_commune_id": commune_id,
                        "notice_code": notice_code,
                        "para_num": para_num,
                        "source_label": "cag_67",
                        "lieu_dit": lieu_dit,
                        "full_text": para_text,
                    },
                )
            )

    logger.info(
        "CAG 67: %d communes, %d paragraphes OCRisées", len(communes), len(records)
    )
    return records


def notice_matches_site(record: RawRecord, site: dict) -> bool:
    """True when a CAG notice plausibly describes the stored site.

    Requires the same commune and a name overlap (lieu-dit or site name
    appearing in the notice text, in either direction).
    """
    if normalize_name(record.commune or "") != normalize_name(site.get("commune") or ""):
        return False
    site_name = normalize_name(site.get("nom_site") or "")
    if not site_name:
        return False
    lieu_dit = normalize_name(record.extra.get("lieu_dit") or "")
    raw = normalize_name(record.raw_text or "")
    return (
        (lieu_dit and (lieu_dit in raw or site_name in lieu_dit))
        or site_name in raw
        or raw in site_name
    )