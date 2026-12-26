## ADDED Requirements

### Requirement: Normalisation chronologique des variantes
Le système SHALL exposer un outil `normaliser_periode` qui convertit un texte chronologique
brut en une période canonique (`Hallstatt`, `La Tène`, `Hallstatt/La Tène` ou `indéterminé`)
avec, le cas échéant, sa sous-période et ses bornes en années, en s'appuyant sur le
référentiel `data/reference/periodes.json`.

#### Scenario: Variantes d'une même période
- **WHEN** on normalise « Ha D », « Hallstatt final » ou « premier âge du Fer »
- **THEN** les trois renvoient la même période canonique `Hallstatt` avec les mêmes bornes
  en années issues du référentiel

#### Scenario: Notation en siècles
- **WHEN** on normalise « VIe s. av. J.-C. »
- **THEN** le système renvoie la période contenant ce siècle (`Hallstatt`) avec les bornes
  correspondantes, sans inventer de sous-période si le siècle déborde sur plusieurs

#### Scenario: Accents indifférents
- **WHEN** on normalise « premier age du fer » (sans accents)
- **THEN** le résultat est identique à « premier âge du Fer » (accents normalisés avant
  comparaison)

#### Scenario: Texte non documenté
- **WHEN** le texte ne correspond à aucune période connue (ex. « Néolithique final »)
- **THEN** le système renvoie `indéterminé` sans bornes inventées

### Requirement: Bornes issues du référentiel unique
Les bornes en années renvoyées par `normaliser_periode` SHALL provenir de
`data/reference/periodes.json`, source unique partagée avec la logique Python
(`periode.py`, `datation_parser.py`).

#### Scenario: Parité avec la logique Python
- **WHEN** on normalise une variante avec le module Node et avec la logique Python
- **THEN** les deux renvoient la même période, la même sous-période et les mêmes bornes

### Requirement: Lecture seule de la normalisation
L'outil `normaliser_periode` SHALL se contenter de lire le référentiel ; il SHALL n'écrire
dans aucune base (DuckDB ni Neo4j) ni dans aucun fichier.

#### Scenario: Aucune écriture
- **WHEN** l'outil est appelé
- **THEN** seules des lectures du référentiel sont émises, sans mutation