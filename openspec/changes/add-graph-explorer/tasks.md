## 1. Backend — requêtes graphe (lecture seule)

- [ ] 1.1 Ajouter `GET /api/graph/health` : disponibilité Neo4j + comptages (nœuds Site, relations), dégradation propre si arrêté.
- [ ] 1.2 Ajouter `GET /api/graph/subgraph?site_id=&depth=` : sous-graphe d'un site + voisins (phases, sources, références) jusqu'à la profondeur choisie, via `cypherObjects`.
- [ ] 1.3 Ajouter `GET /api/graph/neighbors?site_id=&n=` : N nœuds voisins d'un site, en lecture seule.
- [ ] 1.4 Imposer la lecture seule : refuser toute requête d'écriture (MATCH/RETURN uniquement).

## 2. Front — onglet « Graphe »

- [ ] 2.1 Ajouter l'onglet « Graphe » et sa vue dans `web/src/App.tsx` (réutilisation du thème).
- [ ] 2.2 Construire la visualisation force-directed (SVG/canvas) des nœuds et relations.
- [ ] 2.3 Brancher la navigation du voisinage (sélection d'un site → sous-graphe, profondeur 1–2).
- [ ] 2.4 Ouvrir `SiteDetailPanel` au clic sur un nœud Site.
- [ ] 2.5 Ajouter les filtres (type de nœud, site, profondeur) et la dégradation si Neo4j est arrêté.

## 3. Tests et documentation

- [ ] 3.1 Tester les requêtes graphe (sous-graphe, voisinage, santé) via une instance isolée, avec Neo4j démarré.
- [ ] 3.2 Vérifier que le graphe reste inchangé après les requêtes (non-régression lecture seule).
- [ ] 3.3 Mettre à jour `docs/UI.md` et `README.md` (onglet « Graphe », routes, prérequis Neo4j).