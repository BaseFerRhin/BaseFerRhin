## Why

L'explorateur React permet déjà de **corriger** des données via un workflow de propositions auditées (`corrections.json` + `audit_trail.json`), mais il n'offre aucun moyen de **saisir** de nouvelles données ni d'**importer/exporter** des fichiers. Les chercheurs doivent enrichir la base (nouveaux sites, corrections en masse) hors outil, ce qui casse la traçabilité. Une saisie guidée — avec provenance obligatoire et piste d'audit — permet d'enrichir les données sans jamais écrire dans DuckDB, tout en conservant la règle « aucune donnée inventée ».

## What Changes

- **Nouvel onglet « Saisie »** dans l'explorateur React : un formulaire qui propose un **nouveau site** ou une **correction** d'un site existant. Les propositions sont écrites dans `corrections.json` et ajoutées à `audit_trail.json` (statut « proposée »), avec provenance obligatoire. DuckDB reste en lecture seule.
- **Import de fichiers** (CSV / GeoJSON / JSON) : dépose d'un fichier, détection du format, comptage des lignes, **validation** (lignes valides / rejetées avec motif), provenance (nom du fichier source), puis création de propositions via le même workflow audité. Aucune écriture directe dans DuckDB.
- **Export de données** (GeoJSON / CSV / JSON) : export en **lecture seule** des sites, avec périmètre « tous » ou « sélection filtrée ». Ne produit aucune proposition.
- **Barre d'outils Import/Export** dans l'onglet Saisie, et un carton « Import & export » dans la colonne de droite (à côté de « Provenance & audit »).
- **Maquette de design** fournie : `docs/saisie-mockup.png` (et sa source `docs/saisie-mockup.html`), fidèle au thème sombre archéologique.

## Capabilities

### New Capabilities

- `site-data-entry` : formulaire de saisie d'un nouveau site ou d'une correction, avec provenance obligatoire et piste d'audit ; les propositions vont dans `corrections.json` / `audit_trail.json`, jamais dans DuckDB.
- `data-import-export` : import de fichiers (CSV / GeoJSON / JSON) validé puis converti en propositions auditées, et export en lecture seule (GeoJSON / CSV / JSON) des sites, avec périmètre configurable.

### Modified Capabilities

_(aucune — `openspec/specs/` ne contient pas encore de spécifications principales archivées ; les capacités des changements existants ne sont pas des specs principales.)_

## Impact

- **Code front** : nouvel onglet « Saisie » et composants React (`web/src/components/`), réutilisation du thème et des filtres existants (`FiltersContext`).
- **Code serveur** : nouvelles routes Express (`web/server/`) pour enregistrer une proposition (saisie), importer un fichier (validation + propositions) et exporter les sites ; réutilisation du mécanisme d'audit déjà en place (`/api/correction`).
- **Données** : lecture de DuckDB (export) ; écriture dans `data/output/corrections.json` et `data/output/audit_trail.json` (propositions). DuckDB inchangé.
- **Dépendances** : aucune dépendance lourde nouvelle ; parsing CSV/GeoJSON côté serveur (bibliothèques légères ou `csv` natif de Node).
- **Documentation** : mise à jour de `docs/UI.md` et `README.md` ; maquette dans `docs/saisie-mockup.png`.