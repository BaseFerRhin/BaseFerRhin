## Why

L'application couvre maintenant six vues (Explorateur, Qualité & vérification, Saisie, Analyse spatiale, Statistiques, Graphe), un panneau de détail, une fenêtre « Donnée brute », une fenêtre de suggestions assistant et un assistant latéral — mais la documentation existante (`README.md`, `docs/UI.md`) s'adresse à des développeurs. Les utilisateurs réels (archéologues, chercheurs) ont un niveau informatique débutant : ils n'ont aucune documentation leur expliquant comment lancer l'application, à quoi sert chaque écran, quoi cliquer et quoi attendre. Sans guide, la plateforme reste inutilisable par son public cible.

## What Changes

- **Guide utilisateur complet** `docs/guide.md`, en français, pour un public archéologue à niveau informatique débutant : explications claires et détaillées, mais pas trop longues.
- **Copies d'écran** de chaque vue (6 onglets, panneau de détail, fenêtre « Donnée brute », fenêtre de suggestions, assistant), enregistrées dans `docs/guide/` et référencées avec légende.
- **Procédure de lancement pas à pas** : prérequis, commandes, ce qui doit apparaître à chaque étape.
- **Notice par vue** : à quoi elle sert, les actions principales, les clics à effectuer, ce qu'il faut voir ; chaque terme technique expliqué une première fois.
- **Dépannage** : incidents courants (Ollama arrêté, Neo4j arrêté, rapport de revue absent) avec la remedy correspondante.
- **Menu « Aide » dans l'application** : bouton « ? Aide » dans le header ouvrant une fenêtre qui affiche le guide complet (Markdown rendu dans l'app, captures servies en lecture seule).
- **Lien depuis `README.md`** vers le guide.

## Capabilities

### New Capabilities

- `user-guide` : documentation utilisateur avec copies d'écran, rédigée pour un public archéologue débutant en informatique, fidèle à l'interface réelle.

### Modified Capabilities

_(aucune — `openspec/specs/` ne contient pas encore de spécifications principales archivées.)_

## Impact

- **Documentation** : nouveau `docs/guide.md` + captures `docs/guide/*.png` ; lien dans `README.md` ; pointeur depuis `docs/UI.md`.
- **Code** : aucun changement de comportement — le guide documente l'interface existante en lecture seule.
- **Données** : aucune (DuckDB / Neo4j intouchés).
- **Dépendances** : aucune nouvelle dépendance (captures prises depuis l'application en cours d'exécution).