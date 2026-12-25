## Context

Le projet charge un graphe Neo4j dédié (`data/neo4j`, ports 7476/7689 ; jamais l'instance Homebrew ni celle de UniversalCdisc) avec 5 004 nœuds et 14 212 relations : Site (503), Phase (795), Source (1 298), Ref (1 303) + vocabulaires. Un client HTTP Neo4j existe déjà (`web/server/neo4j.js`, `cypherObjects`). Le panneau de détail de site (`SiteDetailPanel.tsx`) existe. Le graphe n'est consulté que par l'assistant (Ollama), jamais visualisé.

## Goals / Non-Goals

**Goals:**
- Visualiser le graphe (nœuds Site/Phase/Source/Ref + relations) de façon interactive.
- Naviguer le **voisinage** d'un nœud (1–2 sauts).
- **Ouvrir la fiche** d'un site au clic (réutiliser `SiteDetailPanel`).
- Filtrer par type de nœud / par site / profondeur.
- Lecture seule sur le graphe ; rien écrire depuis l'UI.

**Non-Goals:**
- Écrire / modifier le graphe depuis l'UI (le graphe est reconstruit à partir des données).
- Remplacer l'assistant — les deux coexistent.
- Requêtes Cypher arbitraires exposées à l'utilisateur (réservé à l'assistant, avec garde lecture seule).

## Decisions

- **Lecture seule Neo4j.** Toutes les requêtes sont des `MATCH ... RETURN` en lecture. *Pourquoi : le graphe est un artefact reconstruit ; aucune écriture depuis l'UI. Alternative écartée : édition du graphe (casserait la source de vérité).*
- **Routes serveur dédiées.** `GET /api/graph/neighbors?site_id=&depth=` et `GET /api/graph/subgraph?...` via `cypherObjects` existant. *Pourquoi : réutilise le client Neo4j, centralise les requêtes. Alternative écartée : Cypher depuis le front (injection, pas de garde).*
- **Force-directed SVG/canvas maison.** Layout de forces simple (ou mini-bibliothèque légère) — pas de dépendance lourde. *Pourquoi : l'app reste légère, thème maîtrisé. Alternative écartée : vis.js/cytoscape.js (dépendance + thème).*
- **Clic Site → fiche.** Un clic sur un nœud Site ouvre `SiteDetailPanel` (réutilisation). *Pourquoi : cohérence avec l'explorateur.*
- **Nouvel onglet « Graphe ».** Cohérent avec la structure d'onglets existante.

## Risks / Trade-offs

- **[Risque] Graphe complet trop dense (5 004 nœuds)** → Mitigation : sous-graphe limité à un site + voisins (profondeur 1–2), jamais tout d'un coup.
- **[Risque] Layout force-directed lent** → Mitigation : limitation du nombre de nœuds affichés, layout simplifié.
- **[Risque] Neo4j arrêté** → Mitigation : dégrader proprement (message « graphe indisponible », comme l'assistant).
- **[Trade-off] Cypher serveur vs front** : requêtes côté serveur avec garde lecture seule. Accepté — sécurité.

## Migration Plan

- Additif : routes graphe + nouvel onglet ; le graphe est reconstruit par `python -m src.graph`. Rollback : retirer l'onglet et les routes.

## Open Questions

- Faut-il exposer un champ « requête Cypher » (avec garde) ou uniquement la navigation par voisinage ?
- Le graphe doit-il refléter les corrections proposées (non appliquées à DuckDB) ou l'état figé reconstruit ?