# Coloriage-feutre — consignes pour Claude

## Le projet
- Dépôt GitHub : **Tirashi/coloriage-feutre**. Site publié par GitHub Pages depuis `main` : **https://tirashi.github.io/coloriage-feutre/** (l'adresse distingue les majuscules : tout en minuscules ici).
- But : pour un coloriage numéroté (cahiers Disney, un numéro par case, une couleur par numéro en légende), trouver **le feutre acrylique Nicety le plus proche** de chaque couleur de la légende. Un seul foyer d'utilisateurs (l'utilisateur et sa femme), surtout **sur téléphone**.
- Appli en HTML/CSS/JS **vanilla, sans build** : le fichier poussé est celui que sert GitHub Pages. Pas de npm ; si ça grossit, répartir en **scripts classiques** (`<script src>`), pas de framework. Bibliothèque externe seulement si nécessaire, via CDN, **version exacte épinglée**.
- Méthode : chaque couleur → RGB → **CIELAB** (D65), distance **Delta E 2000** ; pour chaque numéro de la légende, les feutres sont classés du plus proche au plus éloigné. Résultat : tableau `numéro du coloriage → feutre conseillé (écart)`, avec un **seuil d'alerte** quand aucun feutre n'est assez proche (idée : proposer alors deux feutres superposés).
- Données : la boîte de feutres (`{n, c, src}` : numéro, couleur hex, `photo` ou `main`) et les coloriages (`{id, titre, legende:[{n, c}], maj}`) vivent dans le `localStorage` de l'appareil, clés `coloriage-feutres` et `coloriage-projets` ; rien dans le dépôt. Changer leur forme = prévoir la lecture des anciennes. Export / import JSON : voir `IDEES.md`.
- **Nuancier imprimé (cas réel, carte Nicety 180 couleurs : 15 lignes de 12, numéro de 3 chiffres sous chaque pastille)** : `analyserNuancier` repère les chiffres (petites taches sombres de même hauteur), les groupe en étiquettes, lit la grille et prélève la couleur de la pastille **au-dessus** de chaque étiquette (les pastilles très pâles marchent aussi). **Les chiffres ne sont pas lus (pas d'OCR)** : les numéros viennent du rang dans la grille à partir d'un « Premier numéro » réglable (1 par défaut), sur 3 chiffres (`norm`). Étiquette non repérée : listée « Pas repérés » ; toucher la photo l'ajoute avec ce numéro. La photo est lue à 2400 px au plus (les chiffres doivent mesurer une quinzaine de pixels : à 1600 px de long, la lecture se dégrade). Essayé sur la vraie carte (photo de l'utilisateur, **jamais dans le dépôt**) : 179 ou 180 pastilles sur 180 selon la taille. Sinon (pas de grille d'étiquettes) : lecture des carrés ci-dessous.
- Autre cas : un **nuancier photographié** fait à la main : un **petit carré colorié (environ 1 cm) par feutre**, numéro écrit à côté, sur papier blanc, à plat, en lumière du jour (un trait fin de feutre ne se repère pas : l'érosion l'efface, comme les chiffres). Le papier blanc sert de référence (balance des blancs). `js/couleurs.js` (fonctions pures, sans dépendance) : conversions, `deltaE2000`, `analyserImage` (mode `traits` pour les carrés, `pastilles` pour une légende), `echantillon` (couleur touchée). `js/app.js` : interface. `style.css` : direction A.

## Règles de travail
- Répondre **en français**.
- **Justesse des couleurs** : les valeurs hex d'une photo sont des **estimations** (lumière, écran, papier, épaisseur du trait). L'interface le dit ; l'essai sur le papier prime. Ne jamais présenter une correspondance comme exacte. Le calcul Delta E est vérifié par des valeurs de référence connues (jeu de test de Sharma et al.) dans `outils/verifications.js`.
- **Maquette d'abord** : avant une refonte de l'interface ou un nouveau type d'écran, une petite maquette (artefact, 2 ou 3 directions sur un écran de téléphone, dans `maquettes/`), puis **attendre la validation** de l'utilisateur. Une retouche dans l'interface existante n'en a pas besoin.
- Développer et pousser **uniquement sur la branche de travail** de la session. Ne pousser sur `main` **que quand l'utilisateur dit « mets à jour main »**, en avance rapide uniquement : `git fetch origin main && git merge-base --is-ancestor origin/main HEAD && git push origin HEAD:main`, puis vérifier avec `git ls-remote origin main` (même empreinte que `HEAD`). Jamais de `--force` sur `main`.
- Messages de commit en français, écrits dans un fichier puis `git commit -F`.
- Tests : `node outils/verifications.js` avant chaque push (rapide, sans navigateur : conversions de couleur, Delta E, lecture d'une photo synthétique avec papier jaunâtre, grille de pastilles numérotées avec une étiquette manquante, cas limites comme page blanche ou deux feutres identiques). Pas de CI pour l'instant. Capture Playwright seulement quand c'est utile (Chromium est préinstallé : `require('playwright')`, sans `playwright install`).
- **Sécurité et droits** : aucune donnée personnelle dans le dépôt. **Pas de photo ni de page scannée d'un cahier de coloriage** (droits d'auteur, les pages Disney ne sont pas à nous) : seuls les numéros et les couleurs de la légende, saisis par l'utilisateur, passent dans l'appli, et restent sur son appareil (`localStorage`, dans un `try/catch`).
- **Crédits** : toute ressource venue d'ailleurs (formules, bibliothèques, polices, images) est citée **dès qu'on l'ajoute** dans la section « Crédits » du `README.md` : nom, créateur, licence, lien vers l'endroit où on l'a prise.
- Accessibilité : « pas pour le moment ».
- **Économie de tokens** : rester dans la même conversation en compactant le contexte (`/compact`) ; demandes précises ; peu de captures ; pas de sous-agents ; lire les fichiers par morceaux. Choix du modèle :
  | Chantier | Modèle |
  |---|---|
  | Retouche, texte, doc, saisie de couleurs | Sonnet |
  | Maquette, discussion d'idées | Sonnet (Opus pour une décision importante) |
  | Nouvelle fonctionnalité bien définie (lecture d'une photo, mode hors ligne) | opusplan |
  | Refonte du calcul de couleurs | Opus |
- Forfait : limite hebdomadaire remise à zéro le mercredi à 19 h ; petits chantiers plutôt en fin de semaine.

## Tenir la documentation à jour
**Cycle d'un projet** : **idée** = quelques lignes dans `IDEES.md` ; dès qu'on la travaille (maquette, décisions), elle devient un **chantier** avec son fichier `specs/<chantier>.md`, et `IDEES.md` ne garde qu'une ligne qui y renvoie. Ne rien effacer : une idée abandonnée garde une ligne (❌ et la raison).

À chaque chantier, quand c'est pertinent : `CLAUDE.md` (nouvelle règle, **une ligne** dans « En cours »), `README.md` (description pour les utilisateurs, crédits), `IDEES.md` (✅ quand c'est fait, ❌ et la raison quand c'est abandonné).

## Leçons apprises (reprises des autres dépôts)
- GitHub Pages **distingue les majuscules** dans l'adresse (404 sur Patron-crochet le 29/11).
- Une feuille de style qui met `display` sur un élément annule l'attribut `hidden` : garder `[hidden]{display:none!important}`.
- Si l'appli devient installable (PWA) : `sw.js` sert les fichiers **réseau d'abord**, tout nouveau fichier va dans la liste de cache, et `VERSION` change à chaque modification d'un fichier servi. Après une mise à jour de `main`, dire à l'utilisateur de recharger (fermer et rouvrir l'appli deux fois).
- Le site GitHub Pages et les CDN **ne sont pas joignables** depuis l'environnement de Claude (proxy 403) : vérifier le déploiement avec les outils GitHub (run « pages build and deployment »), les versions de bibliothèques sur `registry.npmjs.org`, puis demander un essai sur le téléphone.
- Une maquette = **une** idée, avec seulement ce qui a été demandé ; les ajouts se proposent en texte, à part.

## En cours / à vérifier
- **Démarrage** (29/11) : dépôt créé, GitHub Pages configuré, ce fichier en place. Prochaine étape : `feutres.json` à partir du nuancier, puis le calcul et un premier écran (voir `IDEES.md`).
- **Maquette 1** (29/11) : [maquette](https://claude.ai/artifact/PjQEFv2qzYG2Qc3oWfUdpV), direction **A « liste claire »** choisie (thème clair, vert `#17806D`, Inter ; feutres en lignes, « Ajouter par photo » avec numéros à vérifier, projet = titre + légende).
- **Version 1 de l'interface** (29/11) : les trois écrans de la maquette programmés + une liste « Mes coloriages » (ajout hors maquette) ; lecture du nuancier imprimé Nicety ajoutée après un premier essai raté sur la vraie photo (la 1re version ne repérait ni les pastilles pâles ni les numéros imprimés). **À essayer avec de vraies photos sur le téléphone** (nuancier Nicety, légende d'un coloriage). Prochaine étape : l'écran de correspondance (maquette d'abord, voir `IDEES.md`).
- **Légende photographiée** (29/11) : essai sur la vraie photo d'une légende (15 carrés en colonne, page dans l'ombre, teinte bleutée) : le papier n'est plus une couleur unique mais un **fond local** (`fondLocal`, par blocs), seuil plus bas, filtres de forme/taille, puis **prolongement de la file** de carrés alignés (carrés pâles ou collés au bord, `prolonger`) : 15/15 trouvés. Les chiffres ne sont pas lus (ordre = rang). **À réessayer sur le téléphone.**
- **Cache du téléphone** (29/11) : après une mise à jour de `main`, le navigateur a gardé l'ancien JS (même résultat qu'avant sur la capture). Les scripts et la feuille de style portent `?v=N` dans `index.html` : **augmenter N à chaque modification** d'un fichier servi.
- **Écran « Quel feutre prendre ? »** (29/11) : maquette 2, direction **B « cartes »** choisie et programmée (`#correspondance/<id>`, bouton dans « Mes coloriages », `C.correspondance`). Seuils provisoires 3 / 8 à régler à l'essai. Scripts en `?v=3`. **À essayer sur le téléphone.**
