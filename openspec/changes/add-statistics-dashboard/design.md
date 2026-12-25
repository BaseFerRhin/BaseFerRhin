## Context

L'explorateur React (`web/`) expose `/api/stats` (comptes par type / période / pays) mais sans visualisation. DuckDB contient `sites` (503), `phases` (795), `sources` (1 298). Le thème sombre et les sous-périodes (Ha C → LT D) existent déjà (`theme.ts`). Aucun tableau de bord statistique n'est présent.

## Goals / Non-Goals

**Goals:**
- Visualiser les **répartitions** (période, type, pays, région).
- Afficher une **frise d'occupation** chronologique.
- Montrer la **richesse en sources** par site.
- Afficher des **indicateurs de qualité** (% géolocalisé, % daté, % avec source).
- Réutiliser le thème ; ne rien écrire dans DuckDB.

**Non-Goals:**
- Modifier DuckDB (lecture seule).
- Graphiques interactifs avancés (zoom, drill-down) — hors périmètre.
- Export du tableau de bord — l'export existe déjà via la Saisie.

## Decisions

- **Lecture seule DuckDB.** Toutes les agrégations lisent la base ; aucune écriture. *Pourquoi : règle du projet.*
- **Graphiques SVG légers.** Barres/secteurs/frise dessinés en SVG maison (ou une mini-bibliothèque sans dépendance lourde). *Pourquoi : l'app reste légère, thème maîtrisé. Alternative écartée : Chart.js/recharts (dépendance + thème à adapter).*
- **Agrégations côté serveur.** Étendre `/api/stats` ou ajouter des routes (richesse en sources, indicateurs de qualité). *Pourquoi : centralise la logique, réutilise `query()`. Alternative écartée : tout en front (lourd, duplication).*
- **Indicateurs de qualité dérivés.** % géolocalisé = sites avec lat/lon non null / total ; % daté = sites avec au moins une phase datée ; % avec source = sites avec ≥ 1 source. *Pourquoi : définitions simples et directes, auditées dans les rapports qualité existants.*
- **Nouvel onglet « Statistiques ».** Cohérent avec la structure d'onglets existante (Explorateur / Qualité / Saisie).

## Risks / Trade-offs

- **[Risque] SVG maison limité en interactivité** → Mitigation : tooltips simples au survol ; suffisant pour une vue d'ensemble.
- **[Risque] Indicateurs de qualité ambigus** → Mitigation : définir chaque métrique explicitement (formules dans la spec), s'aligner sur `src/quality`.
- **[Trade-off] Réutilisation de `/api/stats` vs nouvelles routes** : étendre l'existant plutôt que dupliquer. Accepté — rétrocompatible.

## Migration Plan

- Additif : routes d'enrichissement + nouvel onglet ; DuckDB inchangé. Rollback : retirer l'onglet et les routes.

## Open Questions

- Faut-il croiser les graphiques avec les filtres actifs (période/type) ou toujours afficher la base entière ?
- Les indicateurs de qualité doivent-ils refléter l'état courant (après corrections proposées) ou l'état figé de DuckDB ?

## Décisions (Open Questions tranchées)

- **Répartitions : base entière.** Les répartitions du tableau de bord décrivent la
  base entière (état figé de DuckDB), sans croisement avec les filtres actifs.
  *Pourquoi : les routes d'agrégation (`/api/stats*`) sont côté serveur et sans
  paramètres de filtre ; le croisement avec les filtres existe déjà dans
  « Analyse spatiale » (densité) — le dupliquer n'apporte rien.*
- **Indicateurs de qualité : état figé de DuckDB.** Les indicateurs reflètent
  l'état figé de DuckDB (lecture seule), PAS les corrections proposées mais non
  appliquées (`corrections.json`). *Pourquoi : la base fait foi ; une correction
  « proposée » n'est appliquée que par une étape déterministe distincte — les
  indicateurs ne doivent pas anticiper des modifications non validées.*