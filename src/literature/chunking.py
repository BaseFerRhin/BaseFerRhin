"""Découpage en passages tracés : offsets exacts, jamais à cheval sur deux unités (page/notice)."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass

from .config import CHUNK_MAX, CHUNK_OVERLAP, CHUNK_TARGET, OCR_SCORE_MIN

_FR = frozenset(
    "le la les des du de un une et est dans sur par pour au aux que qui avec ce cette ses son "
    "sont été plus ou où en à il elle ont pas lieu fouille découvert".split()
)
_DE = frozenset(
    "der die das und ist von mit den dem des ein eine auf für nicht sich zu im am als auch bei "
    "wurde wurden aus nach über zur zum werden sind einer".split()
)
_WORD = re.compile(r"[A-Za-zÀ-ÿ]+")


def detecter_langue(texte: str) -> str:
    """'fr' ou 'de' (mots-outils) ; 'fr' en cas d'égalité, le corpus étant surtout français."""
    mots = [m.lower() for m in _WORD.findall(texte)]
    fr = sum(1 for m in mots if m in _FR)
    de = sum(1 for m in mots if m in _DE)
    return "de" if de > fr * 1.2 and de >= 2 else "fr"


def score_ocr(texte: str) -> float:
    """Part de lettres parmi les caractères non blancs (1.0 = propre, bas = bruit OCR)."""
    utiles = [c for c in texte if not c.isspace()]
    if not utiles:
        return 0.0
    lettres = sum(1 for c in utiles if c.isalpha() or c in "'’-.,;:()")
    return lettres / len(utiles)


def qualite_ocr(texte: str) -> tuple[str, float]:
    s = score_ocr(texte)
    return ("ok" if s >= OCR_SCORE_MIN else "faible", round(s, 3))


@dataclass(frozen=True)
class Morceau:
    debut: int
    fin: int
    texte: str


def _lignes(texte: str) -> list[tuple[int, int]]:
    """Spans (début, fin) des lignes, fin exclusive, sans le saut de ligne."""
    spans, pos = [], 0
    for ligne in texte.split("\n"):
        spans.append((pos, pos + len(ligne)))
        pos += len(ligne) + 1
    return spans


def _decouper_ligne_longue(texte: str, debut: int, fin: int, maxi: int) -> list[tuple[int, int]]:
    out, a = [], debut
    while fin - a > maxi:
        coupe = texte.rfind(" ", a + maxi // 2, a + maxi)
        coupe = coupe if coupe > a else a + maxi
        out.append((a, coupe))
        a = coupe + (1 if texte[coupe : coupe + 1] == " " else 0)
    out.append((a, fin))
    return out


def decouper(
    texte: str,
    cible: int = CHUNK_TARGET,
    maxi: int = CHUNK_MAX,
    chevauchement: int = CHUNK_OVERLAP,
) -> list[Morceau]:
    """Découpe `texte` en morceaux dont `texte[debut:fin]` est exactement le passage.

    Les morceaux s'arrêtent sur des fins de ligne (ou de mot pour une ligne trop longue) ;
    chaque morceau recouvre le précédent d'environ `chevauchement` caractères.
    """
    unites: list[tuple[int, int]] = []
    for d, f in _lignes(texte):
        if f - d > maxi:
            unites.extend(_decouper_ligne_longue(texte, d, f, maxi))
        elif f > d:
            unites.append((d, f))
    morceaux: list[Morceau] = []
    i = 0
    while i < len(unites):
        debut = unites[i][0]
        j = i
        while j + 1 < len(unites) and unites[j + 1][1] - debut <= maxi and unites[j][1] - debut < cible:
            j += 1
        fin = unites[j][1]
        brut = texte[debut:fin]
        if brut.strip():
            morceaux.append(Morceau(debut, fin, brut))
        if j + 1 >= len(unites):
            break
        # reprise : première unité dont le début est dans la zone de chevauchement, en avançant d'au moins 1
        k = j + 1
        while k - 1 > i and fin - unites[k - 1][0] <= chevauchement:
            k -= 1
        i = max(k, i + 1)
    return morceaux


def passage_id(doc_sha: str, cle_unite: str, debut: int, fin: int) -> str:
    h = hashlib.sha256(f"{doc_sha}|{cle_unite}|{debut}|{fin}".encode()).hexdigest()
    return f"PASS-{h[:16]}"
