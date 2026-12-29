"""Embeddings locaux via Ollama (/api/embed) ; aucun appel à un service distant."""

from __future__ import annotations

import json
import urllib.error
import urllib.request

import pyarrow as pa

from . import store
from .config import EMBEDDING_MODEL, OLLAMA_URL


class ModeleIndisponible(RuntimeError):
    pass


class ModeleDifferent(RuntimeError):
    pass


def embarquer(textes: list[str], modele: str = EMBEDDING_MODEL, url: str = OLLAMA_URL) -> list[list[float]]:
    req = urllib.request.Request(
        f"{url}/api/embed",
        data=json.dumps({"model": modele, "input": textes}).encode(),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.load(r)["embeddings"]
    except urllib.error.HTTPError as e:
        corps = e.read().decode(errors="replace")[:200]
        if e.code == 404:
            raise ModeleIndisponible(
                f"Modèle d'embedding « {modele} » absent d'Ollama : `ollama pull {modele}` ({corps})"
            ) from e
        raise
    except urllib.error.URLError as e:
        raise ModeleIndisponible(f"Ollama injoignable ({url}) : {e.reason}") from e


def verifier_modele(db, modele: str) -> None:
    """Refuse de mélanger des vecteurs de modèles différents (ré-indexation complète exigée)."""
    enregistre = store.lire_meta(db, "embedding_model")
    if enregistre and enregistre != modele:
        raise ModeleDifferent(
            f"L'index contient des vecteurs « {enregistre} », le modèle configuré est « {modele} » : "
            "relancer avec --reset-vecteurs pour tout recalculer."
        )


def calculer_vecteurs(db, modele: str = EMBEDDING_MODEL, lot: int = 16, reset: bool = False) -> int:
    """Ajoute les vecteurs des passages qui n'en ont pas encore ; renvoie le nombre ajouté."""
    if reset and db.table_exists(["vecteurs"]):
        db.drop_table("vecteurs")
        store.table_meta(db).delete("cle = 'embedding_model'")
    verifier_modele(db, modele)
    passages = store.table_passages(db)
    deja = set()
    if db.table_exists(["vecteurs"]):
        deja = {r["passage_id"] for r in db.open_table("vecteurs").search().select(["passage_id"]).limit(10**9).to_list()}
    a_faire = [
        r for r in passages.search().select(["passage_id", "texte"]).limit(10**9).to_list()
        if r["passage_id"] not in deja
    ]
    ajoutes, table = 0, None
    for i in range(0, len(a_faire), lot):
        morceau = a_faire[i : i + lot]
        vecs = embarquer([r["texte"] for r in morceau], modele)
        if table is None:
            if db.table_exists(["vecteurs"]):
                table = db.open_table("vecteurs")
            else:
                dim = len(vecs[0])
                schema = pa.schema([("passage_id", pa.string()), ("vecteur", pa.list_(pa.float32(), dim))])
                table = db.create_table("vecteurs", schema=schema)
                store.ecrire_meta(db, "embedding_model", modele)
                store.ecrire_meta(db, "embedding_dim", str(dim))
        table.add([{"passage_id": r["passage_id"], "vecteur": v} for r, v in zip(morceau, vecs, strict=True)])
        ajoutes += len(morceau)
    return ajoutes
