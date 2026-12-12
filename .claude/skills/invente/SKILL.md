---
name: invente
description: Ajouter à un jeu dessin2jeu une idée que le jeu ne sait pas encore faire (double saut, dash, téléporteur, aimant à objets, combo, ennemi qui se divise, bouclier, checkpoint, mini-carte, nouveau pouvoir…) en écrivant un module maison propre à ce jeu. Pour un jeune créateur, sans jargon. Suivre aussi le skill `jeu`.
---

# Inventer une nouvelle mécanique

Suis la façon de parler et de travailler du skill `jeu`. Lis `docs/MODULES.md` (comment écrire un module, ce qu'on trouve dans `game`) et vérifie dans `docs/JEU-JSON.md` que l'idée n'existe pas déjà (un réglage, une règle ou un effet suffit souvent).

## Comprendre l'idée

C'est souvent quelque chose qu'il a aimé dans un jeu. Avant d'écrire, fais-la préciser **comme un joueur**, une question à la fois :
- Comment on la déclenche ? (une touche, ramasser un objet, un score, un endroit…)
- Qu'est-ce qu'on voit et entend ?
- Combien de fois / combien de temps ? Il y a une limite ?

Puis résume en une phrase : « Donc : quand tu appuies sur V, ta fée fonce vers l'avant pendant une demi-seconde, et elle ne peut pas recommencer avant 1 seconde. C'est ça ? »

## L'écrire

1. Un fichier par idée : `mes-jeux/<nom>/modules/<idee>.js` (nom simple : `dash.js`, `aimant.js`).
2. L'ajouter à la liste : `"modules": ["/mes-jeux/<nom>/modules/<idee>.js"]` dans `jeu.json`.
3. Utiliser ce qui existe déjà : `game.preset(...)` pour les particules, `game.sounds.play(...)` pour le son, `game.banner(...)` pour un message, `game.apply([...])` pour les effets de règles.
4. Une touche nouvelle : choisis-en une libre (pas les flèches, Espace, X, C, P, M, Entrée) et **dis-lui laquelle**. `V`, `B`, `F`, `Shift` sont de bons choix.
5. Si l'idée doit se déclencher par une règle, crée un effet (`D2J.effet`) ou une condition (`D2J.condition`) : il pourra la réutiliser dans d'autres règles.
6. Les réglages de l'idée (durée, force…) en constantes en haut du fichier, avec un commentaire clair : vous pourrez les ajuster ensemble.

## Vérifier

```bash
node tools/scratch-check/verifier.js <nom>
```
Il signale un module qui a une erreur. Le robot ne connaît pas les nouvelles touches : pour tester l'idée elle-même, écris un petit script puppeteer (dans le dossier temporaire, pas dans le projet) qui appuie sur la touche et vérifie l'effet, comme dans `tools/scratch-check/editeur-test.js`. La page se recharge toute seule : il peut essayer tout de suite.

## Limites

- Une idée qui servirait à beaucoup de jeux (un nouvel effet, une option) va plutôt dans le moteur, de façon générique et documentée (voir « Quand le jeu ne sait pas encore faire » dans le skill `jeu`). Un module, c'est pour ce qui est propre à son jeu.
- Pas de commit ni de push, et pas de mots comme git ou version avec lui : tout reste sur l'ordinateur.
- Une idée trop grosse (un jeu de course, du multijoueur en ligne…) : propose une version réalisable qui garde ce qui l'amuse, en une ou deux étapes.
