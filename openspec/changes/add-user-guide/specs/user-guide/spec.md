## ADDED Requirements

### Requirement: Guide rédigé pour un public non développeur

Le guide utilisateur SHALL être rédigé en français pour un public archéologue à niveau informatique débutant, en expliquant chaque terme technique utilisé.

#### Scenario: jargon expliqué

- **WHEN** le guide mentionne un terme technique (DuckDB, Neo4j, Ollama, CAG…)
- **THEN** le guide l'explique en langage clair dès sa première occurrence

### Requirement: Copie d'écran par vue

Le guide SHALL comporter une copie d'écran pour chaque vue de l'interface (les six onglets, le panneau de détail, la fenêtre « Donnée brute », la fenêtre de suggestions, l'assistant), enregistrée dans le dépôt et référencée avec une légende.

#### Scenario: tour complet documenté

- **WHEN** le lecteur ouvre le guide
- **THEN** chaque vue documentée est accompagnée de sa copie d'écran et d'une légende

### Requirement: Explications claires et concises

Chaque section du guide SHALL décrire les actions en étapes numérotées courtes, sans digression inutile.

#### Scenario: action lisible

- **WHEN** le lecteur veut effectuer une action (filtrer, corriger, suggérer, exporter…)
- **THEN** le guide donne les clics à effectuer en étapes numérotées, sans détour

### Requirement: Fidélité à l'interface

Le guide MUST NOT décrire des fonctions inexistantes dans l'application ; les copies d'écran MUST être capturées depuis l'application en cours d'exécution, sans fabrication.

#### Scenario: aucune fonction inventée

- **WHEN** le guide est rédigé
- **THEN** seules des vues et actions existantes, vérifiées dans l'application, y sont documentées

### Requirement: Procédure de lancement pas à pas

Le guide SHALL contenir une procédure de lancement pas à pas (prérequis, commandes, ce qui doit apparaître à chaque étape).

#### Scenario: premier lancement

- **WHEN** un lecteur débutant suit la procédure
- **THEN** il atteint l'interface sans connaissance préalable

### Requirement: Dépannage des incidents courants

Le guide SHALL contenir une section de dépannage pour les incidents courants (Ollama arrêté, Neo4j arrêté, rapport de revue absent).

#### Scenario: moteur IA arrêté

- **WHEN** le lecteur rencontre un message « Ollama injoignable » ou « Graphe indisponible »
- **THEN** le guide donne le remède correspondant (commande à lancer, ce qu'il doit voir)

### Requirement: Menu « Aide » dans l'application

Le système SHALL exposer un bouton « ? Aide » dans le header de l'explorateur ouvrant une fenêtre affichant le guide utilisateur complet (Markdown rendu dans l'application), en lecture seule.

#### Scenario: ouvrir le guide depuis l'application

- **WHEN** l'utilisateur clique sur le bouton « ? Aide » du header
- **THEN** le système affiche le guide utilisateur complet avec ses copies d'écran, sans requête d'écriture

#### Scenario: guide servi en lecture seule

- **WHEN** la fenêtre de demande le guide
- **THEN** le système renvoie le Markdown du guide et ses captures en lecture seule, sans toucher aux données