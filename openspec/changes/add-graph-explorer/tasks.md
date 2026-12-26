## 1. Backend — requêtes graphe (lecture seule)

- [x] 1.1 Ajouter `GET /api/graph/health` : disponibilité Neo4j + comptages (nœuds Site, relations), dégradation propre si arrêté.
- [x] 1.2 Ajouter `GET /api/graph/subgraph?site_id=&depth=` : sous-graphe d'un site + voisins (phases, sources, références) jusqu'à la profondeur choisie, via `cypherObjects`.
- [x] 1.3 Ajouter `GET /api/graph/neighbors?site_id=&n=` : N nœuds voisins d'un site, en lecture seule.
- [x] 1.4 Imposer la lecture seule : refuser toute requête d'écriture (MATCH/RETURN uniquement).

## 2. Front — onglet « Graphe »

- [x] 2.1 Ajouter l'onglet « Graphe » et sa vue dans `web/src/App.tsx` (réutilisation du thème).
- [x] 2.2 Construire la visualisation force-directed (SVG/canvas) des nœuds et relations.
- [x] 2.3 Brancher la navigation du voisinage (sélection d'un site → sous-graphe, profondeur 1–2).
- [x] 2.4 Ouvrir `SiteDetailPanel` au clic sur un nœud Site.
- [x] 2.5 Ajouter les filtres (type de nœud, site, profondeur) et la dégradation si Neo4j est arrêté.

## 3. Tests et documentation

- [x] 3.1 Tester les requêtes graphe (sous-graphe, voisinage, santé) via une instance isolée, avec Neo4j démarré.
- [x] 3.2 Vérifier que le graphe reste inchangé après les requêtes (non-régression lecture seule).
- [x] 3.3 Mettre à jour `docs/UI.md` et `README.md` (onglet « Graphe », routes, prérequis Neo4j).

## 4. Vue complète — tous les sites et toutes les relations

- [x] 4.1 Ajouter `GET /api/graph/all` : graphe complet (tous les nœuds + toutes les relations), en lecture seule (garde MATCH/RETURN, aucune troncature).
- [x] 4.2 Ajouter le mode « Tous les sites » dans `GraphExplorer.tsx` : rendu **canvas** (~5 004 nœuds / ~14 212 relations — trop lourd pour un SVG force-directed O(n²)), layout en grappes **déterministe** (sites en grille, voisins de chaque site en spirale autour), pan/zoom à la molette.
- [x] 4.3 Conserver le clic sur un nœud Site → `SiteDetailPanel` en vue complète ; les filtres par type de nœud s'appliquent aux deux vues.
- [x] 4.4 Tester `/api/graph/all` sur instance isolée (intégrité référentielle + invariant lecture seule) et mettre à jour la documentation.
- [x] 4.5 Remplacer la vue complète en grappes-par-grille par la vue « Carte graphe » : sites à leur position géographique réelle (corridor du Rhin), taille du point ∝ nombre de relations, « fleur » des voisins au clic + zoom, fondu « Toutes les relations », sites sans coordonnées signalés sous la carte.