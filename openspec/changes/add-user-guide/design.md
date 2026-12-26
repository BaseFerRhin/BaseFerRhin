# Design — guide utilisateur (`add-user-guide`)

## Public et ton

- Archéologues / chercheurs, **niveau informatique débutant** : phrases courtes,
  étapes concrètes, aucun jargon non expliqué. Chaque terme technique est
  expliqué une première fois en langage clair (« DuckDB = la base de données
  locale qui range les sites », « Neo4j = base de données en graphe »,
  « Ollama = le moteur d'IA qui tourne sur le poste »).
- **Détaillé mais pas trop long** : chaque section tient en un paragraphe court
  + une copie d'écran + les étapes numérotées ; pas de digression.

## Format

- Document Markdown unique `docs/guide.md` (lisible sur GitHub / VS Code,
  imprimable), captures PNG dans `docs/guide/`.
- Structure : 1) ce qu'est BaseFerRhin → 2) lancer l'application → 3) tour de
  l'interface (onglet par onglet) → 4) travailler les données (saisie, import /
  export, corrections) → 5) l'assistant → 6) dépannage → 7) glossaire.
- Chaque copie d'écran porte une légende, « ce que vous devez voir » et les
  clics à effectuer.

## Copies d'écran

- Captures prises depuis l'application en cours d'exécution (`localhost:5177`)
  avec le navigateur intégré de l'agent (une capture par vue / modale),
  enregistrées dans `docs/guide/` sous des noms explicites
  (`01-explorateur.png`, `02-qualite.png`, `03-saisie.png`,
  `04-spatial.png`, `05-stats.png`, `06-graphe.png`, `07-detail.png`,
  `08-donnee-brute.png`, `09-suggestion.png`, `10-assistant.png`).
- Le thème sombre de l'application est celui réellement rendu : les captures
  sont fidèles, aucune capture fabriquée ou retouchée.
- Si une fenêtre est indisponible au moment de la capture, la procédure de
  capture est documentée dans la tâche et la capture est prise dès que la
  fenêtre redevient visible — jamais de place-holder inventé.

## Vérification

- Toutes les captures référencées existent et s'affichent (liens relatifs).
- Fidélité : le guide décrit uniquement ce qui existe, recoupé avec
  `docs/UI.md` et l'application en cours d'exécution.
- Lisibilité : relecture « débutant » — chaque acronyme expliqué, chaque
  action numérotée.

## Open Questions (choix recommandés retenus)

- **Format** : Markdown unique vs pages multiples → **Markdown unique**
  (circulation et impression simples, un seul fichier à ouvrir).
- **Langue** : **français** (public cible francophone).
- **Outil de capture** : **navigateur intégré de l'agent** vs dépendance
  navigateur ajoutée au projet → navigateur intégré (aucune dépendance
  lourde, aligné avec la règle du projet).
- **Menu « Aide »** : bouton « ? Aide » dans le header (à côté de « ✨
  Assistant ») ouvrant une fenêtre modale ; le Markdown est rendu par un
  **mini-rendu maison** (subset du Markdown utilisé par le guide : titres,
  paragraphes, listes, images, gras, code, citations) — aucune dépendance
  ajoutée. La route `GET /api/guide` sert le Markdown en lecture seule et
  `/guide-assets` sert les captures ; les images du guide sont résolues vers
  `/guide-assets/…`.