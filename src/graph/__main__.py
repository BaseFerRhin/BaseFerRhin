"""CLI du graphe Neo4j BaseFerRhin : ``python -m src.graph [commande]``.

Commandes :
  start   démarre l'instance Neo4j dédiée (data/neo4j, ports 7476/7689)
  stop    arrête l'instance
  status  état de l'instance
  schema  applique les contraintes d'unicité
  load    charge sites, phases, sources et références/métadonnées (idempotent)
  verify  affiche les comptages du graphe
  all     start + schema + load + verify
  ask     exécute une requête Cypher en lecture (ex. « ask 'MATCH (s:Site) RETURN count(s)' »)

Garde-fous : cette CLI ne pilote que l'instance du projet ; jamais l'instance Homebrew
(7474/7687) ni celle de UniversalCdisc (7475/7688).
"""

from __future__ import annotations

import argparse
import sys

from . import load_graph as L
from . import neo4j_local as N


def _print_counts() -> None:
    c = L.counts()
    nodes = c["nodes"]
    total = sum(nodes.values())
    print(f"  Nœuds : {total}")
    for label, n in sorted(nodes.items()):
        print(f"    {label:<12} {n}")
    rels = c["rels"]
    if rels:
        print(f"  Relations : {sum(rels.values())}")
        for t, n in sorted(rels.items()):
            print(f"    {t:<16} {n}")


def main() -> None:
    parser = argparse.ArgumentParser(description="BaseFerRhin — graphe Neo4j")
    parser.add_argument(
        "command",
        nargs="?",
        default="status",
        choices=["start", "stop", "status", "schema", "load", "verify", "all", "ask"],
    )
    parser.add_argument("cypher", nargs="*", help="Requête Cypher pour « ask »")
    args = parser.parse_args()

    cmd = args.command

    if cmd == "ask":
        statement = " ".join(args.cypher).strip()
        if not statement:
            parser.error("« ask » requiert une requête Cypher")
        try:
            res = N.query(statement)
        except RuntimeError as exc:
            print(f"Erreur Cypher : {exc}", file=sys.stderr)
            sys.exit(1)
        cols = res["columns"]
        print(" | ".join(cols))
        for row in res["rows"]:
            print(" | ".join("" if v is None else str(v) for v in row))
        return

    if cmd == "start":
        N.start()
        print(f"Neo4j démarré : http://{N.HOST}:{N.HTTP_PORT} (bolt {N.BOLT_PORT})")
        return

    if cmd == "stop":
        N.stop()
        print("Neo4j arrêté.")
        return

    if cmd == "status":
        print(N.status())
        return

    # Les commandes ci-dessous exigent une instance joignable.
    if not N.running():
        print("L'instance Neo4j ne tourne pas : démarrage…")
        N.start()
        print(f"Neo4j démarré : http://{N.HOST}:{N.HTTP_PORT} (bolt {N.BOLT_PORT})")

    if cmd == "schema":
        done = N.apply_schema()
        print(f"Schéma appliqué : {len(done)} contraintes.")
        return

    if cmd == "load":
        counts = L.load()
        print("Chargement terminé.")
        _print_counts()
        return

    if cmd == "verify":
        _print_counts()
        return

    if cmd == "all":
        done = N.apply_schema()
        print(f"Schéma appliqué : {len(done)} contraintes.")
        L.load()
        print("Graphe complet.")
        _print_counts()
        return


if __name__ == "__main__":
    main()