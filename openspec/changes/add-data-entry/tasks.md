## 1. Dépôt de propositions et audit (socle serveur)

- [x] 1.1 Créer le dépôt `data/output/site_proposals.json` (enregistrements de nouveaux sites) avec ses helpers lecture/écriture, distinct de `corrections.json` (corrections de champs).
- [x] 1.2 Étendre la piste d'audit pour journaliser les propositions de nouveaux sites dans `audit_trail.json` (action `saisie:nouveau-site`, statut « proposée », auteur + horodatage).
- [x] 1.3 Imposer la provenance : rejeter toute proposition (saisie ou import) sans source identifiable, avec un message explicite.

## 2. Routes serveur

- [x] 2.1 Ajouter `POST /api/saisie` : enregistrer une proposition de nouveau site (statut « proposée ») + audit ; ne jamais écrire dans DuckDB.
- [x] 2.2 Brancher la correction de champs existante sur le même mécanisme (réutiliser `/api/correction`), en capturant avant/après + provenance.
- [x] 2.3 Ajouter `GET /api/export?format=geojson|csv|json&scope=all|filtered` : export en lecture seule des sites depuis DuckDB, sans créer de proposition.

## 3. Import de fichiers

- [x] 3.1 Ajouter `POST /api/import` : analyse d'un fichier CSV / GeoJSON / JSON de sites.
- [x] 3.2 Valider chaque ligne (champs requis, coordonnées dans la zone du Rhin supérieur) et compter lignes valides / rejetées avec motif.
- [x] 3.3 Créer une proposition par ligne valide en rattachant le nom du fichier comme provenance ; renvoyer la liste des rejetées avec motifs.

## 4. Front — onglet « Saisie »

- [x] 4.1 Ajouter l'onglet « Saisie » et sa vue dans `web/src/App.tsx` (réutilisation du thème).
- [x] 4.2 Construire le formulaire en sections (Identification, Localisation, Description & état, Phases, Sources) avec le mode « Nouveau site / Corriger un site ».
- [x] 4.3 Ajouter la mini-carte MapLibre pour la localisation (clic pour positionner le point, recadrage).
- [x] 4.4 Ajouter la colonne droite « Provenance & audit » et le carton « Import & export » (conformes à `docs/saisie-mockup.png`).
- [x] 4.5 Brancher la barre d'outils Import/Export et les boutons du formulaire sur les routes (`/api/saisie`, `/api/import`, `/api/export`).

## 5. Tests et documentation

- [x] 5.1 Tester le dépôt de propositions et l'imposition de la provenance (rejet sans source). — `web/tests/e2e.test.js`
- [x] 5.2 Tester l'import (lignes valides / rejetées avec motif) et l'export (lecture seule, périmètres all/filtered). — `web/tests/e2e.test.js`
- [x] 5.3 Vérifier que DuckDB reste inchangé après une saisie ou un import (non-régression lecture seule). — `web/tests/e2e.test.js` (invariant 503 sites)
- [x] 5.4 Mettre à jour `docs/UI.md` et `README.md` (onglet « Saisie », import/export, workflow de propositions).