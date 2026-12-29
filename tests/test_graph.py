"""Graphe Neo4j : construction des lignes (sans Neo4j) et, si l'instance tourne, comptages."""

from __future__ import annotations

import pytest

from src.graph import load_graph as L
from src.graph import neo4j_local as N


def test_sites_correspondent_au_rapport():
    sites = L.build_sites()
    assert len(sites) == 814
    assert all(s["site_id"] for s in sites)
    assert {s["verdict"] for s in sites} <= {
        "ok", "à_vérifier", "incohérent", "non_recoupé", "non_géolocalisé",
    }


def test_refs_et_vocabulaires_viennent_du_rapport():
    refs, vocab = L.build_refs()
    assert len(refs) == 1303
    assert {r["kind"] for r in refs} == {"arkeogis", "cag67", "cag68", "geo"}
    assert {v["name"] for v in vocab["nature"]} <= {
        "atelier", "dépôt", "habitat", "nécropole", "oppidum", "sanctuaire", "tumulus", "voie",
    }
    # Aucune valeur inventée : chaque ligne de vocabulaire pointe une Ref existante.
    ids = {r["ref_id"] for r in refs}
    assert all(v["ref_id"] in ids for rows in vocab.values() for v in rows)


def test_phases_sources_dans_duckdb():
    phases, sources = L.build_phases_sources()
    assert len(phases) == 1550
    assert len(sources) == 2928


@pytest.mark.skipif(not N.running(), reason="instance Neo4j BaseFerRhin arrêtée")
def test_graphe_charge_correspond_aux_sources():
    c = L.counts()
    assert c["nodes"]["Site"] == 503
    assert c["nodes"]["Phase"] == 795
    assert c["nodes"]["Source"] == 1298
    assert c["nodes"]["Ref"] == 1303
