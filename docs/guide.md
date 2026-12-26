# Guide utilisateur — BaseFerRhin

**BaseFerRhin** est une application pour explorer les sites de l'âge du Fer
(Hallstatt et La Tène) du Rhin supérieur (Alsace, Bade-Wurtemberg,
Rhineland-Palatatin). Elle répertorie 503 sites, avec leurs phases
d'occupation, leurs sources archéologiques et leurs vérifications croisées.

Tout fonctionne **sur votre propre ordinateur** : les données sont rangées
dans une base locale (DuckDB) et l'intelligence artificielle de l'assistant
(Ollama) tourne aussi en local. L'application **ne modifie jamais vos
données** : toute correction proposée est d'abord enregistrée comme
*proposition*, contrôlable dans une piste d'audit.

Ce guide explique chaque écran pas à pas, avec des copies d'écran. Aucune
connaissance informatique n'est nécessaire : chaque terme technique est
expliqué la première fois qu'il apparaît.

## 1. Lancer l'application

1. Ouvrez un terminal (l'application « Terminal » sur macOS).
2. Allez au dossier du projet : `cd BaseFerRhin` (adaptez le chemin au vôtre).
3. Démarrez l'application : `cd web && npm run dev`.
   - La première fois uniquement, lancez `npm install` avant cette commande.
4. Ouvrez votre navigateur (Chrome, Firefox…) à l'adresse :
   **http://localhost:5177**.

**Ce que vous devez voir :** l'en-tête BaseFerRhin avec six onglets, et
l'onglet « Explorateur » qui montre une carte de la région du Rhin avec des
points colorés (un point = un site).

Modules facultatifs (seulement pour certaines fonctions) :

- **Assistant** (questions intelligentes) : lancez `ollama serve` dans un
  autre terminal.
- **Onglet « Graphe »** : lancez la base de graphe avec
  `python -m src.graph start`.

![Page d'accueil de BaseFerRhin](guide/01-explorateur.png)
*L'onglet « Explorateur » : carte, filtres à gauche, tableau des sites en bas.*

## 2. Explorateur : carte, filtres, fiche du site

L'onglet « Explorateur » est la page d'accueil.

- Les points colorés de la carte : chaque point est un site ; la couleur
  indique le type de site (habitat, nécropole, oppidum…).
- Le panneau de gauche : les filtres (période, type de site, pays) — cochez
  une case pour restreindre la carte et le tableau.
- Le tableau en bas : tous les sites ; cliquez sur une ligne pour ouvrir la
  fiche du site à droite.

La fiche montre toutes les informations du site : commune, pays,
coordonnées, phases d'occupation, sources bibliographiques, vérifications.

**Bouton « Donnée brute (DuckDB) »** : en haut de la fiche, il ouvre une
fenêtre qui montre l'enregistrement complet du site, tel que rangé dans la
base — tous les champs, y compris les vides, affichés tels quels (`null`).
Cette fenêtre sert à vérifier : rien ne peut être modifié depuis ici.

![Fiche du site](guide/07-detail.png)
*La fiche du site « Achenheim » : type, commune, coordonnées, phases, sources.*

![Fenêtre Donnée brute](guide/08-donnee-brute.png)
*La fenêtre « Donnée brute » : l'enregistrement complet, valeurs absentes affichées `null`.*

## 3. Qualité & vérification

Cet onglet liste les points à vérifier : les sites dont les coordonnées ne
recoupent pas les sources (notices CAG, ArkeoGIS), ou dont la datation pose
question.

- Chaque carte : le site, la catégorie (coordonnées, référence, période) et
  le statut (`open` = à traiter, `resolved` = traité).
- **« Corriger »** : ouvre un formulaire pour proposer une correction
  (enregistrée comme proposition « proposée », rien n'est écrit directement).
- **« ✨ Suggestion »** : l'assistant propose des corrections étayées par les
  sources seules, avec justification et source citée. Valider une suggestion
  enregistre une correction « proposée ».
- Une carte dont le site a une proposition en attente porte le badge
  « proposition en attente » : la question reste `open` tant que la
  correction n'est pas appliquée.

![Qualité & vérification](guide/02-qualite.png)
*Les cartes de revue : statut, fichiers sources, avant → après.*

![Suggestions de l'assistant](guide/09-suggestion.png)
*La fenêtre de suggestions : corrections proposées, avec justification et source.*

## 4. Saisie : ajouter et enrichir sans risque

Pour ajouter un site ou enrichir la base sans toucher à la base principale :

- **« Nouveau site »** : formulaire (identification, localisation avec une
  mini-carte, description, phases, sources).
- **« Corriger un site »** : recherche d'un site existant et proposition de
  modifications.
- Colonne de droite : export en lecture seule (GeoJSON / CSV / JSON) et
  import d'un fichier qui crée une proposition par ligne valide.

Chaque envoi crée une **proposition auditée** (statut « proposée »). La base
principale n'est jamais modifiée depuis l'interface.

![Saisie](guide/03-saisie.png)
*L'onglet « Saisie » : formulaire nouveau site et import / export.*

## 5. Analyse spatiale

L'onglet « Analyse spatiale » montre les répartitions des sites : carte de
densité (heatmap) avec rayon et intensité ajustables, densité par région /
période / type, répartition par altitude (les sites sans altitude sont
signalés, jamais inventés), distance au Rhin (proxy documenté) et voisinage
(N sites les plus proches).

![Analyse spatiale](guide/04-spatial.png)
*L'onglet « Analyse spatiale » : carte de densité et répartitions.*

## 6. Statistiques

L'onglet « Statistiques » montre des graphiques simples : répartition des
sites par période / type / pays / région, frise chronologique d'occupation
(Ha C → LT D), richesse en sources et indicateurs de qualité (% géolocalisé,
% daté, % avec source) avec leurs dénombrements. Les indicateurs reflètent
l'état figé de la base.

![Statistiques](guide/05-stats.png)
*L'onglet « Statistiques » : graphiques et indicateurs de qualité.*

## 7. Graphe : les relations entre les données

L'onglet « Graphe » montre les relations entre sites, phases, sources et
références :

- **« Carte graphe »** : tous les sites à leur position géographique réelle
  (le corridor du Rhin émerge) ; la taille du point est proportionnelle au
  nombre de relations. Cliquez sur un site : sa « fleur » (ses voisins)
  s'ouvre, avec un zoom et sa fiche.
- **« Toutes les relations »** : case pour tracer toutes les relations.
- **« Sous-graphe (1 site) »** : vue concentrée sur un site et ses voisins.

Si la base de graphe est arrêtée : message « Graphe indisponible » (pas
d'erreur bloquante).

![Graphe](guide/06-graphe.png)
*L'onglet « Graphe » : la carte graphe, sites à leur position géographique.*

## 8. Assistant : poser des questions

Le bouton « ✨ Assistant » de l'en-tête ouvre un panneau latéral qui répond
à vos questions (sites, communes, critères) en s'appuyant sur le graphe. Il
peut aussi agir sur l'interface : ouvrir une fiche, appliquer des filtres,
mettre des sites en évidence. Il n'invente aucune donnée : si la réponse n'est
pas dans le graphe, il le dit.

![Assistant](guide/10-assistant.png)
*Le panneau de l'assistant : questions et réponses appuyées sur le graphe.*

## 9. Dépannage

- **« Ollama injoignable » / l'assistant ne répond pas** : lancez le moteur
  avec `ollama serve` dans un terminal, puis rechargez la page.
- **« Graphe indisponible »** : la base de graphe est arrêtée — lancez-la
  avec `python -m src.graph start` (instance dédiée au projet).
- **« Rapport de revue indisponible »** : générez-le avec
  `python -m src.quality --review`.
- **Page blanche / port déjà utilisé** : une autre application occupe le
  port ; fermez-la, ou relancez le terminal.

## 10. Glossaire

- **DuckDB** : la base de données locale qui range les sites (la base « principale »).
- **Neo4j** : la base de données en graphe qui range les sites et leurs relations.
- **Ollama** : le moteur d'intelligence artificielle qui tourne sur votre ordinateur.
- **CAG 67 / CAG 68** : notices d'inventaires archéologiques (sources publiées).
- **ArkeoGIS** : base de données publique de sites archéologiques.
- **Hallstatt / La Tène** : les deux grandes périodes de l'âge du Fer.
- **Proposition** : correction enregistrée mais non appliquée (statut « proposée »), contrôlable dans la piste d'audit.