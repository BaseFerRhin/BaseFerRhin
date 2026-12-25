## Context

L'explorateur React (`web/`) affiche 503 sites sur une carte MapLibre (coordonnées WGS84 issues de DuckDB, altitude disponible). Les filtres (période, type, pays) sont partagés via `FiltersContext`. DuckDB est en **lecture seule** ; aucune analyse spatiale (densité, altitude, distances) n'existe. Les chercheurs analysent la distribution des sites hors outil.

## Goals / Non-Goals

**Goals:**
- Visualiser la **densité** de sites (heatmap superposable aux points).
- Analyser la **densité par département / région**.
- Analyser l'**altitude** et la **proximité des cours d'eau**.
- Calculer les **distances / voisinage** entre sites.
- Réutiliser le thème et les filtres ; ne rien écrire dans DuckDB.

**Non-Goals:**
- Modifier DuckDB ou les coordonnées (lecture seule).
- Analyse spatiale prédictive (modèles de suitability) — hors périmètre.
- Import de couches externes (rivières, relieved) — on se limite aux données en base.

## Decisions

- **Lecture seule DuckDB.** Toutes les analyses lisent la base ; aucune écriture. *Pourquoi : règle du projet. Alternative écartée : pré-agrégation dans un cache (inutile à cette échelle — 503 sites).*
- **Heatmap via MapLibre.** Couche `heatmap` native de MapLibre GL JS (pas de dépendance lourde), superposable aux points existants. *Pourquoi : MapLibre est déjà en place. Alternative écartée : deck.gl (dépendance lourde).*
- **Agrégations côté serveur.** Densité par région, tranches d'altitude, distances : requêtes SQL DuckDB via de nouvelles routes Express. *Pourquoi : centralise la logique, réutilise `query()`. Alternative écartée : tout en front (lourd, duplication).*
- **Hydrologie : proxy par distance au Rhin.** Sans couche rivières en base, on approxime la proximité hydrologique par la distance à un tracé du Rhin (ou au centroïde des sites riverains). *Pourquoi : pas de donnée hydro en base. Alternative écartée : importer une couche rivières (hors périmètre).*
- **Nouvel onglet « Analyse spatiale » + bascules de couches.** Un onglet dédié (comme Saisie) avec les cartes/indicateurs, et des bascules de couches sur la carte. *Pourquoi : cohérent avec la structure existante.*

## Risks / Trade-offs

- **[Risque] Heatmap illisible à faible zoom** → Mitigation : rayon/intensité ajustables, légende.
- **[Risque] Proxy hydrologique approximatif** → Mitigation : assumer explicitement (distance au Rhin), documenter la limite.
- **[Trade-off] Distances en projection** : calculer les distances en Lambert-93 (ou haversine WGS84) pour être exact. Accepté — `x_l93`/`y_l93` existent en base.

## Migration Plan

- Additif : nouvelles routes + nouvel onglet ; DuckDB inchangé. Rollback : retirer l'onglet et les routes.

## Open Questions

- Faut-il croiser la densité avec les filtres actifs (période/type) ou toujours tout afficher ?
- Source d'altitude fiable pour tous les sites (beaucoup null) — comment traiter les absences ?