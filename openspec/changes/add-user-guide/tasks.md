## 1. Inventaire et préparation

- [x] 1.1 Inventorier les vues et actions à documenter (six onglets, panneau de détail, fenêtre « Donnée brute », fenêtre de suggestions, assistant, saisie / import / export).
- [x] 1.2 Figer la structure du guide (intro, lancement, tour de l'interface, données, assistant, dépannage, glossaire).

## 2. Copies d'écran

- [ ] 2.1 Lancer l'application et capturer une copie d'écran de chaque vue / modale (navigateur intégré), enregistrées dans `docs/guide/` sous des noms explicites.
- [ ] 2.2 Vérifier chaque copie d'écran visuellement (vue correcte, thème sombre réel, lisible).

## 3. Rédaction

- [x] 3.1 Rédiger l'introduction et la procédure de lancement pas à pas.
- [x] 3.2 Rédiger les sections par vue (copie d'écran + légende + étapes numérotées + jargon expliqué).
- [x] 3.3 Rédiger les sections dépannage et glossaire.

## 4. Vérification et intégration

- [ ] 4.1 Vérifier que toutes les captures référencées existent et s'affichent (liens relatifs).
- [x] 4.2 Vérifier la fidélité : aucune fonction inventée (recoupement `docs/UI.md` + application en cours d'exécution).
- [x] 4.3 Ajouter le lien dans `README.md` et un pointeur depuis `docs/UI.md`.

## 5. Menu « Aide » dans l'application

- [x] 5.1 Ajouter la route `GET /api/guide` (lecture seule : renvoie le Markdown du guide) + service statique des captures (`/guide-assets`).
- [x] 5.2 Ajouter le bouton « ? Aide » dans le header et la fenêtre affichant le guide (Markdown rendu par un mini-rendu maison, captures résolues).
- [x] 5.3 Tester la route `/api/guide` sur instance isolée + vérifier la fenêtre dans le navigateur.