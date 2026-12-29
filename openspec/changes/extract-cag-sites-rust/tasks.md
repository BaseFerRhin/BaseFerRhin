## 1. Setup

- [x] 1.1 Créer le crate `sub_projet/cag-extract-rs` (clap CLI : `--pdf`, `--out`, `--pages`)
- [x] 1.2 Ajouter dépendances (pdfium-render, serde, regex, anyhow) et vérifier le build

## 2. Texte et mise en page

- [x] 2.1 Lire caractères/lignes avec bbox, taille et gras par page
- [x] 2.2 Supprimer en-têtes/pieds, ordonner deux colonnes
- [x] 2.3 Dé-césure et reconstruction des paragraphes

## 3. Découpage

- [x] 3.1 Détecter les titres de commune (001–006 en test)
- [x] 3.2 Détecter les sites `N* (NNN)` / `(NNN)` avec état conservé entre pages
- [x] 3.3 Test d'intégration : Achenheim = 10 sites, Albé = 0 site

## 4. Images

- [x] 4.1 Extraire les JPEG vers `images/`
- [x] 4.2 Détecter les légendes « Fig. NN » et rattacher à commune/site

## 5. Normalisation et sorties

- [x] 5.1 Dictionnaire FR/DE période et type de site, confiance
- [x] 5.2 Écrire `communes.jsonl`, `sites.jsonl`, `figures.jsonl`, `report.json`
- [x] 5.3 Exécuter sur le PDF complet et relire les anomalies
