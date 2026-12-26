# coloriage-feutre

Retrouve la couleur du feutre la plus proche pour les cahiers de coloriage numérotés.

## Où en est l'appli
- **Mes feutres** : on photographie le nuancier imprimé de la boîte (cartes Nicety 180 couleurs : l'appli repère les pastilles d'après les numéros imprimés) ou un nuancier fait à la main (un petit carré colorié par feutre, le numéro écrit à côté) ; l'appli repère les carrés, corrige la couleur du papier, et l'on vérifie les numéros. Autant de photos que l'on veut, ou un feutre à la fois, ou à la main.
- **Nouveau coloriage** : un titre et la légende du coloriage (numéro et couleur), lue sur une photo ou saisie à la main.
- Tout reste sur l'appareil (`localStorage`), sauf une boîte que l'on choisit d'envoyer ; les photos ne sont ni envoyées ni enregistrées.
- **Plusieurs boîtes de feutres** : « Mes boîtes » liste tes boîtes ; chaque boîte a ses feutres (photo, saisie à la main). Les feutres déjà ajoutés sont dans « Ma boîte » (renommable). Pour chaque coloriage, tu choisis les boîtes où piocher.
- **Envoyer une boîte** : dans une boîte, « Envoyer cette boîte » crée un lien à partager (SMS, messagerie) ; la personne qui l'ouvre peut ajouter une copie de la boîte aux siennes. Si le lien s'ouvre dans le navigateur de la messagerie, le copier et le coller dans « Mes boîtes » → « Recevoir une boîte ». La boîte est contenue dans le lien : qui a le lien peut la lire.
- **Quel feutre prendre ?** : dans « Mes coloriages », le bouton « Quel feutre ? » donne, pour chaque numéro de la légende, le feutre de ta boîte le plus proche, avec son écart (très proche, un peu différent, aucun assez proche). Les couleurs d'une photo sont des estimations : essaie le feutre sur le papier.

Les couleurs lues sur une photo sont des **estimations** : l'essai sur le papier fait foi.

## Vérifications
`node outils/verifications.js` (conversions de couleur, écart Delta E 2000, lecture d'une photo synthétique).

## Crédits
- **Inter**, police de Rasmus Andersson, licence SIL Open Font 1.1, chargée depuis Google Fonts : https://fonts.google.com/specimen/Inter
- **Écart de couleur CIEDE2000** : Gaurav Sharma, Wencheng Wu, Edul N. Dalal, « The CIEDE2000 color-difference formula: implementation notes, supplementary test data, and mathematical observations », *Color Research & Application* 30(1), 2005, p. 21-30 ; leurs données de test servent aux vérifications. https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/
- **Conversion sRGB vers CIELAB** (illuminant D65) : formules de la CIE, telles que résumées par Bruce Lindbloom : http://www.brucelindbloom.com/
