## ADDED Requirements

### Requirement: Agrégation de sites
Le système SHALL exposer un outil `agreger_sites` renvoyant des comptes de sites groupés par
période, par type ou par zone (`region_admin`/`pays`), sur DuckDB en lecture seule. Les
comptes par période SHALL dénombrer des sites distincts (un site avec plusieurs phases d'une
même période compte une fois).

#### Scenario: Comptes par période
- **WHEN** on agrège par période
- **THEN** le système renvoie, pour chaque période, le nombre de sites distincts ayant au
  moins une phase de cette période

#### Scenario: Comptes par type ou zone
- **WHEN** on agrège par type ou par zone
- **THEN** le système renvoie le nombre de sites par modalité, trié par compte décroissant

#### Scenario: Valeur absente signalée
- **WHEN** une modalité n'a aucune donnée (zone inconnue)
- **THEN** elle est signalée telle quelle, jamais comptée zéro sur donnée inventée

### Requirement: Mini-graphique dans le panneau assistant
L'interface SHALL rendre les résultats d'agrégation sous forme de mini-graphique (barres)
dans le panneau assistant, sans dépendance ajoutée (SVG inline), lisible sans la couleur
seule et accessible au clavier.

#### Scenario: Rendu des barres
- **WHEN** une réponse d'agrégation est affichée
- **THEN** chaque modalité est une barre dont la hauteur est proportionnelle au compte, avec
  le compte en texte

#### Scenario: Accessibilité
- **WHEN** le mini-graphique est rendu
- **THEN** il porte un rôle image et un texte alternatif reprenant les comptes, consultable
  au clavier

### Requirement: Lecture seule de l'agrégation
L'outil `agreger_sites` SHALL émettre uniquement des requêtes de lecture sur DuckDB ; aucune
écriture dans DuckDB ni Neo4j.

#### Scenario: Aucune écriture
- **WHEN** l'outil d'agrégation est appelé
- **THEN** seules des requêtes de lecture sont émises, sans mutation de la base