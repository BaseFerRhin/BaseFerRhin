## Context

L'explorateur React (`web/`) expose deux onglets — **Explorateur** et **Qualité & vérification** — au-dessus d'une base **DuckDB en lecture seule** (`src/keplergl/data/sites.duckdb`). Un workflow de **corrections** existe déjà : le bouton « Corriger » n'écrit jamais dans DuckDB, il journalise une proposition dans `data/output/corrections.json` et l'ajoute à `data/output/audit_trail.json` (statut « proposée »). Le projet impose deux règles : **ne jamais muter DuckDB** depuis l'interface et **ne jamais inventer de donnée** (toute valeur doit venir d'une source). Une base **Neo4j** (`data/neo4j`) et un **assistant** (Ollama) complètent l'outil.

Il manque un moyen de **saisir** de nouvelles données (nouveau site ou correction en masse) et d'**importer/exporter** des fichiers. Les chercheurs enrichissent aujourd'hui la base hors outil, ce qui rompt la traçabilité. La maquette de l'onglet « Saisie » est fournie : `docs/saisie-mockup.png` (source `docs/saisie-mockup.html`).

Participants : chercheurs (saisissent/proposent), gestionnaires de données (valident les propositions par une étape déterministe distincte).

## Goals / Non-Goals

**Goals:**
- Formulaire de **saisie** d'un nouveau site ou d'une correction, avec **provenance obligatoire** et piste d'audit.
- **Import** de fichiers CSV / GeoJSON / JSON : validation des lignes puis création de propositions auditées.
- **Export** en lecture seule (GeoJSON / CSV / JSON), périmètre « tous » ou « sélection filtrée ».
- Réutiliser le thème sombre et les filtres existants ; ne rien écrire dans DuckDB.

**Non-Goals:**
- Écrire directement dans DuckDB (l'application des propositions reste une étape déterministe séparée).
- Saisie collaborative en temps réel, ou édition du graphe Neo4j depuis l'UI (le graphe est reconstruit à partir des données).
- Validation métier archéologique automatique (la validation reste humaine).

## Decisions

- **Écriture par propositions, jamais par DuckDB.** La saisie et l'import produisent des enregistrements au statut « proposée », journalisés comme le « Corriger » existant. *Pourquoi : préserve le principe « DuckDB en lecture seule » déjà en place. Alternative écartée : écriture directe dans DuckDB (casserait la traçabilité et la règle du projet).*
- **Deux dépôts de propositions distincts mais une même piste d'audit.** Les corrections de champs existantes restent dans `corrections.json` ; les **nouvelles fiches de site** (enregistrement complet) vont dans un dépôt dédié `data/output/site_proposals.json`. Les deux alimentent `audit_trail.json`. *Pourquoi : le schéma de `corrections.json` est champ par champ (`before`/`after`) et ne porte pas un enregistrement complet ; séparer évite de alourdir ce format. Alternative écartée : tout dans `corrections.json` avec un discriminant `kind` (mélange deux formes de données).*
- **Provenance obligatoire.** Chaque proposition (saisie ou import) porte une source : le champ « Source de la saisie » pour le formulaire, le nom du fichier pour l'import. Une proposition sans provenance est refusée. *Pourquoi : règle « aucune donnée inventée » du projet.*
- **Import validé avant proposition.** Le fichier est analysé, chaque ligne validée (champs requis, coordonnées dans la zone du Rhin), puis seules les lignes valides deviennent des propositions ; les rejetées sont listées avec motif. *Pourquoi : éviter de polluer la piste d'audit avec des lignes Invalides. Alternative écartée : importer aveuglément (propage les erreurs).*
- **Export en lecture seule, sans audit.** L'export lit DuckDB et produit un fichier ; il ne crée aucune proposition. *Pourquoi : aucune modification, donc pas de piste d'audit.*
- **Front : nouvel onglet « Saisie », composants réutilisables.** Formulaire en sections (Identification, Localisation, Description & état, Phases, Sources) + colonne droite « Provenance & audit » et carton « Import & export ». La localisation utilise la carte MapLibre existante (clic pour positionner). Réutilisation de `FiltersContext` pour le périmètre d'export. *Pourquoi : cohérence visuelle et fonctionnelle avec l'explorateur.*
- **Aucune dépendance lourde.** Parsing CSV/GeoJSON côté serveur avec des bibliothèques légères (ou le module `csv`/`JSON` natif de Node). *Pourquoi : l'app reste légère.*

## Risks / Trade-offs

- **[Risque] Deux formes de propositions (champ vs enregistrement) qui divergent** → Mitigation : dépôts séparés mais piste d'audit unifiée ; schéma documenté dans les specs.
- **[Risque] Import d'un très gros fichier** → Mitigation : limite de taille, validation par lots, comptage avant création des propositions.
- **[Risque] Coordonnées hors zone du Rhin importées** → Mitigation : validation géographique (zone du Rhin supérieur) avant proposition.
- **[Trade-off] Aucune écriture directe dans DuckDB** : les propositions doivent être appliquées par une étape déterministe distincte (déjà le cas pour « Corriger »). Accepté — c'est la règle du projet.
- **[Risque] Doublons** (un site importé existe déjà) → Mitigation : signalement des correspondances probables à la validation (non résolu en phase de saisie).

## Migration Plan

- Ajout de routes Express et de l'onglet React ; **aucune migration de données** (DuckDB inchangé).
- Déploiement : les nouvelles routes sont additif ; l'onglet « Saisie » peut être masqué tant qu'il n'est pas validé.
- Rollback : retirer l'onglet et les routes ; `corrections.json` / `audit_trail.json` / `site_proposals.json` sont additifs et sans effet sur l'existant.

## Open Questions

- Le dépôt des nouvelles fiches (`site_proposals.json`) doit-il fusionner avec `corrections.json` à terme, ou rester séparé ?
- L'import doit-il proposer une déduplication contre les sites existants (correspondance par nom + commune) ?
- Qui a le droit d'« appliquer » les propositions (rôle / permission), et par quelle commande ?