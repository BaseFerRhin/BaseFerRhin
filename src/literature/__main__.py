"""CLI : ``python -m src.literature [index|embed|stats]``.

  index   découpe les documents en passages et les stocke (idempotent, plein texte)
  embed   calcule les embeddings Ollama (modèle local, ex. bge-m3) des passages sans vecteur
  link    rattache les passages aux site_id (ref_graphe, toponyme) dans liens.sqlite
  extract relations (règles, + --llm : modèle local) → relations.sqlite, hors du graphe de référence
  stats   comptages de l'index

Garde-fous : aucune écriture dans DuckDB ni dans Neo4j ; tout reste sous data/literature/.
"""

from __future__ import annotations

import argparse
import sys

from . import embeddings, indexer, store
from .config import EMBEDDING_MODEL, LANCE_DIR


def _stats(db) -> None:
    docs, pas = store.table_documents(db), store.table_passages(db)
    print(f"  Index         : {LANCE_DIR}")
    print(f"  Documents     : {docs.count_rows()}")
    print(f"  Passages      : {pas.count_rows()}")
    if db.table_exists(["vecteurs"]):
        print(f"  Vecteurs      : {db.open_table('vecteurs').count_rows()} "
              f"({store.lire_meta(db, 'embedding_model')}, dim {store.lire_meta(db, 'embedding_dim')})")
    else:
        print("  Vecteurs      : aucun (lancer « embed » avec le modèle Ollama)")


def _lier(db, methodes: list[str]) -> None:
    from src.graph import neo4j_local as N  # lecture seule du graphe de référence

    from . import liens as L

    con = L.ouvrir()
    passages = L.lire_passages(db)
    sites = L.charger_sites(N.query)
    if "ref_graphe" in methodes:
        docs = {r["doc_id"]: r["chemin"] for r in store.table_documents(db).search().limit(100).to_list()}
        doc_ids = {("cag67" if "cag67" in c else "cag68"): d for d, c in docs.items()}
        n = L.remplacer_liens(con, "ref_graphe", L.liens_ref_graphe(passages, L.charger_refs_texte(N.query), doc_ids))
        print(f"  ref_graphe : {n} lien(s)")
    if "toponyme" in methodes:
        n = L.remplacer_liens(con, "toponyme", L.liens_toponyme(passages, L.index_toponymes(sites)))
        print(f"  toponyme   : {n} lien(s)")
    for prov, nb in con.execute("SELECT provenance, count(*) FROM liens GROUP BY provenance"):
        print(f"  {prov:<10} {nb}")


def _extraire(db, a) -> None:
    import json

    from src.graph import neo4j_local as N  # lecture seule du graphe de référence

    from . import liens as L
    from . import relations as R

    passages = L.lire_passages(db)
    idx = L.index_toponymes(L.charger_sites(N.query))
    con = R.ouvrir()
    rapport = R.Rapport(passages=len(passages))
    regles = R.extraire_regles(passages, idx, rapport)
    R.remplacer(con, "regles", regles)
    rapport.gardees.update(r.provenance for r in regles)
    if a.llm:
        docs = {r["doc_id"]: r["chemin"] for r in store.table_documents(db).search().limit(100).to_list()}
        if a.source:
            marqueur = {"cag67": "cag67", "cag68": "cag_68"}[a.source]
            gardes = {d for d, c in docs.items() if marqueur in c}
            passages = [p for p in passages if p["doc_id"] in gardes]
        # passages qui mentionnent un site connu (liens EXTRACTED) en priorité
        con_l = L.ouvrir()
        lies = {r[0] for r in con_l.execute("SELECT DISTINCT passage_id FROM liens WHERE provenance='EXTRACTED'")}
        cible = [p for p in passages if p["passage_id"] in lies][: a.limit]
        modele = R.extraire_modele(cible, lambda prompt: R.appeler_ollama(prompt, a.model), idx, rapport, f"ollama:{a.model}")
        R.remplacer(con, "ollama", modele)
        rapport.gardees.update(r.provenance for r in modele)
        rapport.passages = len(cible)
    resume = {"passages_analyses": rapport.passages, "gardees": dict(rapport.gardees), "ecartees": dict(rapport.ecartees)}
    (store.DATA_DIR / "extraction_report.json").write_text(json.dumps(resume, ensure_ascii=False, indent=2))
    print(f"  Relations gardées {dict(rapport.gardees)} ; écartées {dict(rapport.ecartees)}")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="python -m src.literature", description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    i = sub.add_parser("index")
    i.add_argument("--source", action="append", choices=["cag67", "cag68"], help="limiter à une source")
    i.add_argument("--force", action="store_true", help="ré-indexer même si l'empreinte est inchangée")
    e = sub.add_parser("embed")
    e.add_argument("--model", default=EMBEDDING_MODEL)
    e.add_argument("--reset-vecteurs", action="store_true")
    lk = sub.add_parser("link")
    lk.add_argument("--methode", action="append", choices=["ref_graphe", "toponyme"], help="par défaut : les deux")
    ex = sub.add_parser("extract")
    ex.add_argument("--llm", action="store_true", help="ajoute la passe modèle local (INFERRED), lente")
    ex.add_argument("--model", default="llama3.2:3b", help="modèle Ollama de la passe modèle")
    ex.add_argument("--limit", type=int, default=50, help="nombre de passages pour la passe modèle")
    ex.add_argument("--source", choices=["cag67", "cag68"], help="passe modèle : limiter à une source")
    sub.add_parser("stats")
    a = p.parse_args(argv)

    db = store.connecter()
    if a.cmd == "index":
        r = indexer.indexer(db, a.source, a.force)
        print(f"  Documents {r.documents} (ignorés {r.ignores}, remplacés {r.remplaces}) ; "
              f"passages écrits {r.passages} ; OCR faible {r.ocr_faible} ; langues {r.langues}")
    elif a.cmd == "embed":
        try:
            n = embeddings.calculer_vecteurs(db, a.model, reset=a.reset_vecteurs)
        except (embeddings.ModeleIndisponible, embeddings.ModeleDifferent) as exc:
            print(f"✖ {exc}", file=sys.stderr)
            return 2
        print(f"  {n} vecteur(s) ajouté(s) ({a.model})")
    elif a.cmd == "extract":
        _extraire(db, a)
    elif a.cmd == "link":
        _lier(db, a.methode or ["ref_graphe", "toponyme"])
    _stats(db)
    return 0


if __name__ == "__main__":
    sys.exit(main())
