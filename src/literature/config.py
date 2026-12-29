"""Chemins et constantes du pipeline de littérature."""

from __future__ import annotations

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.environ.get("LITERATURE_DIR", REPO_ROOT / "data" / "literature"))
LANCE_DIR = DATA_DIR / "index"

OLLAMA_URL = os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
EMBEDDING_MODEL = os.environ.get("LITERATURE_EMBEDDING_MODEL", "bge-m3")

# Découpage : fenêtre cible en caractères, plafond dur, chevauchement.
CHUNK_TARGET = 700
CHUNK_MAX = 900
CHUNK_OVERLAP = 100

# Sous ce score (part de lettres parmi les caractères non blancs), l'OCR est jugé faible.
OCR_SCORE_MIN = 0.75

CAG67_OCR_DIR = REPO_ROOT / "data" / "processed" / "cag67_ocr"
CAG68_TEXT = REPO_ROOT / "data" / "analysis" / "cag_68_texte" / "extracted_text.txt"
