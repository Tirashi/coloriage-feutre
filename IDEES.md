# Idées

## Chantiers
- ✅ Maquette 1 (direction A) : feutres par photo, projet = titre + légende. Lien dans `CLAUDE.md`.
- ✅ Première version programmée (29/11) : trois écrans de la maquette, plus la liste « Mes coloriages » (non maquettée, simple liste).

## À faire ensuite
- **Lire les chiffres** (OCR) du nuancier au lieu de déduire les numéros de la grille : utile si la photo ne montre qu'un morceau de la carte (aujourd'hui : régler le « Premier numéro »). Piste : reconnaissance de chiffres sur les gabarits de la photo elle-même ; bibliothèque OCR en CDN à éviter si possible (poids, hors ligne).
- Mieux repérer les étiquettes quand la photo est petite ou les chiffres pâles (une étiquette sur 180 manquait à 2400 px).
- **Correspondance** : pour chaque numéro de la légende, le feutre le plus proche (Delta E 2000) avec son écart, et une alerte quand aucun feutre n'est assez proche. ✅ Fait (29/11) : maquette 2, direction **B « cartes »** ; seuils : très proche ≤ 3, aucun assez proche > 8 (`SEUIL_PROCHE`, `SEUIL_ALERTE` dans `couleurs.js`, à ajuster à l'essai). Reste : deux feutres superposés quand l'alerte s'affiche, alternatives (2e et 3e feutre).
- Proposer deux feutres superposés quand rien n'est assez proche.
- ✅ **Envoyer une boîte par lien** (26/12) : voir `CLAUDE.md`. Reste : exporter / importer toutes les données en fichier JSON (sauvegarde, changement de téléphone, coloriages compris).
- Installer l'appli sur le téléphone (PWA, hors ligne).
- Photo de la légende : essayer avec de vraies pages et régler les seuils de `analyserImage` (pastilles pâles, pastille blanche).

- ✅ **Plusieurs boîtes de feutres** (29/11) : maquette 3, direction B ; voir `CLAUDE.md`. Reste : déplacer un feutre d une boîte à l autre.
