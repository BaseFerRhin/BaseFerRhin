"""Graphe Neo4j de BaseFerRhin : instance dédiée + chargement des métadonnées.

- :mod:`src.graph.neo4j_local` pilote l'instance (data/neo4j, ports 7476/7689) ;
- :mod:`src.graph.load_graph` charge sites, phases, sources et références/métadonnées.

CLI : ``python -m src.graph [start|stop|status|schema|load|verify|all|ask]``.
"""

from .load_graph import build_refs, build_sites, counts, load
from . import neo4j_local

__all__ = ["build_refs", "build_sites", "counts", "load", "neo4j_local"]