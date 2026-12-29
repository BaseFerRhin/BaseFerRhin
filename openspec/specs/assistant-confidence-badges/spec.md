## Purpose

Voir le change archivé `assistant-eval-and-grounding`.

## Requirements

### Requirement: Calcul de confiance côté serveur
Les outils renvoyant des sites SHALL joindre à chacun un bloc `confiance` ({niveau, raisons}) calculé par des règles déterministes, indépendamment du texte généré par le modèle.

#### Scenario: Datation large
- **WHEN** aucune phase du site n'est précise (période indéterminée, sans sous-période, ou bornes chiffrées couvrant plus de 150 ans)
- **THEN** `raisons` contient `datation_large` et le niveau n'est pas `haute`

#### Scenario: Site probable
- **WHEN** le verdict du site est à_vérifier, incohérent, non_recoupé ou non_géolocalisé, ou que sa localisation est au centroïde
- **THEN** `raisons` contient `probable`

#### Scenario: Doublon fusionné
- **WHEN** le site résulte d'une fusion de doublons (selon la règle documentée dans `confidence.js`)
- **THEN** `raisons` contient `doublon_fusionne`

#### Scenario: Aucune réserve
- **WHEN** aucune règle ne s'applique
- **THEN** le niveau est `haute` et `raisons` est vide

### Requirement: Affichage en badge
L'interface SHALL afficher, à côté de chaque `site_id` cité dans une réponse, un badge de confiance dérivé du résultat d'outil correspondant.

#### Scenario: Badge pour un site incertain
- **WHEN** une réponse cite un site dont la confiance est `faible` ou `moyenne`
- **THEN** un badge affiche le niveau, et son infobulle liste les raisons en français

#### Scenario: Source du badge
- **WHEN** le texte du modèle omet ou contredit une réserve
- **THEN** le badge reflète quand même les données de l'outil

#### Scenario: Site cité sans donnée de confiance
- **WHEN** un site cité n'a pas de résultat d'outil dans le tour
- **THEN** aucun badge n'est inventé et la réponse est traitée par le contrôle de citations

### Requirement: Accessibilité des badges
Le badge SHALL être lisible sans la couleur seule (libellé texte) et accessible au clavier pour l'infobulle.

#### Scenario: Navigation clavier
- **WHEN** l'utilisateur place le focus sur un badge
- **THEN** les raisons sont affichées
