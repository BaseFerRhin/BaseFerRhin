## Why

Le projet charge déjà un **graphe Neo4j dédié** (`data/neo4j`, ports 7476/7689) avec 5 004 nœuds et 14 212 relations (Site, Phase, Source, Ref, vocabulaires). Ce graphe est puissant mais **invisible** : seul l'assistant (Ollama) l'interroge en coulisses. Les chercheurs ne peuvent pas explorer les relations entre sites, phases, sources et références (CAG 67/68, ArkeoGIS) — alors que c'est précisément la force d'un graphe : comprendre la provenance et les liens entre données.

## What Changes

- **Nouvel onglet « Graphe »** dans l'explorateur React : une visualisation interactive du graphe Neo4j.
- **Navigation des relations** : sites ↔ phases ↔ sources ↔ références, avec mise en évidence des voisins d'un nœud.
- **Interaction** : clic sur un nœud Site → ouvre la fiche du site (réutilise le panneau de détail) ; clic sur un nœud Source/Ref → affiche ses métadonnées.
- **Filtres de graphe** : par type de nœud, par site, profondeur de exploration (voisins à 1–2 sauts).
- Visualisation force-directed (SVG/canvas maison ou mini-bibliothèque légère), dans le thème sombre.

## Capabilities

### New Capabilities

- `graph-explorer` : exploration interactive du graphe Neo4j (navigation Site/Phase/Source/Ref, voisinage, ouverture de fiche), en lecture seule sur le graphe.

### Modified Capabilities

_(aucune — `openspec/specs/` ne contient pas encore de spécifications principales archivées.)_

## Impact

- **Code front** : nouvel onglet/composant (`web/src/components/`), visualisation de graphe, réutilisation du panneau de détail.
- **Code serveur** : nouvelles routes Express de requêtes graphe (voisins d'un nœud, sous-graphe) via le client Neo4j HTTP existant (`neo4j.js`), en lecture seule.
- **Données** : lecture du graphe Neo4j (`data/neo4j`). Le graphe est reconstruit à partir des données ; aucune écriture depuis l'UI.
- **Dépendances** : aucune dépendance lourde ; force-directed en SVG/canvas maison ou mini-bibliothèque légère.
- **Documentation** : mise à jour de `docs/UI.md` et `README.md`.