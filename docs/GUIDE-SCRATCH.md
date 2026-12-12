# Scratch en 15 minutes

Pour reprendre dans Scratch un jeu généré par `d2j-scratch`, sans avoir jamais touché à Scratch. Lis-le une fois, puis fais la partie « À essayer » avec `jeux/demo-complete.sb3` : en 15 minutes, tu en sauras assez.

> Les noms de blocs sont ceux de Scratch en français. Si l'interface est en anglais : **Paramètres** (en haut à gauche), puis **Langue**, puis **Français**.

---

## 1. Ouvrir, jouer, sauvegarder

| Action | Où cliquer |
|---|---|
| Ouvrir un projet `.sb3` | **Fichier**, puis **Charger depuis votre ordinateur** (dans Scratch Desktop 3.32, ce menu est resté en anglais : *Load from your computer*) |
| Lancer le jeu | le **drapeau vert** au-dessus de la scène |
| Arrêter | le **rond rouge** à côté |
| Jouer en grand | l'icône **plein écran**, en haut à droite de la scène |
| Sauvegarder | **Fichier**, puis **Sauvegarder sur votre ordinateur**. Il n'y a pas de sauvegarde automatique : sauvegarder souvent ! |

Important : **il faut cliquer sur la scène** (le cadre du jeu) avant d'utiliser les flèches, sinon le clavier écrit ailleurs.
On **maintient** les flèches enfoncées : le jeu vérifie à chaque image si la touche est appuyée.

## 2. L'écran en 5 zones

```
┌───────────┬────────────┬──────────────────────┬──────────────────────┐
│ Catégories│  Palette   │   Zone de script     │       SCÈNE          │
│ de blocs  │  de blocs  │  (le programme du    │   (le jeu, 480×360)  │
│ (couleurs)│ (à glisser)│  sprite sélectionné) ├──────────────────────┤
│           │            │                      │ Liste des sprites    │
│           │            │                      │ + Scène/arrière-plans│
└───────────┴────────────┴──────────────────────┴──────────────────────┘
        onglets en haut : Code · Costumes · Sons
```

- **Sprite** : un personnage ou un objet du jeu. Ici : `Héros`, `Objet 1`, `Ennemi 1`.
- **Chaque sprite a son propre programme.** On clique sur un sprite en bas à droite pour voir et modifier *ses* blocs. C'est la source de confusion n°1 : « mon code a disparu », alors qu'on regarde juste un autre sprite.
- **Costume** : une des images d'un sprite (onglet Costumes). Avec plusieurs costumes, on fait une animation.
- **Scène / arrière-plan** : le fond. On clique sur « Scène » tout à droite pour la modifier.
- **Coordonnées** : x va de -240 (gauche) à 240 (droite), y de -180 (bas) à 180 (haut), avec 0,0 au centre.

## 3. Les 6 idées à connaître

| Idée | Bloc | Couleur |
|---|---|---|
| **Démarrer** | `quand le drapeau vert est cliqué` (le bloc « chapeau », toujours en haut d'un script) | Événements, jaune |
| **Bouger** | `ajouter 10 à x`, `aller à x: y:`, `s'orienter à 90`, `glisser en 1 secondes à position aléatoire` | Mouvement, bleu |
| **Répéter** | `répéter indéfiniment` (une « boucle », le cœur de tout jeu) | Contrôle, orange |
| **Décider** | `si <…> alors` | Contrôle, orange |
| **Détecter** | `touche [flèche droite] pressée ?`, `touche le [Héros] ?` (les blocs pointus = questions oui/non) | Capteurs, bleu clair |
| **Retenir** | `ajouter 1 à score`, `mettre score à 0` (une variable = une boîte qui retient un nombre) | Variables, orange foncé |

Les blocs s'emboîtent comme des Lego. On les glisse de la palette vers la zone de script. Pour supprimer un bloc, on le fait glisser vers la palette.

## 4. Ce que contiennent nos projets générés

Chaque script a une **note jaune** (commentaire) qui l'explique, à lire directement dans Scratch.

**Héros**
```
quand le drapeau vert est cliqué
aller à x: 0 y: -100
fixer le sens de rotation gauche-droite      ← sinon il marche la tête en bas quand il va à gauche
répéter indéfiniment
    si <touche [flèche droite] pressée ?> alors
        s'orienter à 90                      ← regarde à droite
        ajouter 8 à x                        ← avance
        costume suivant                      ← animation (s'il a plusieurs costumes)
    si <touche [flèche gauche] pressée ?> alors   (pareil vers la gauche, -90 et -8)
    si <touche [flèche haut] pressée ?> alors  ajouter 8 à y
    si <touche [flèche bas] pressée ?> alors   ajouter -8 à y
```

**Objet** (à attraper)
```
quand le drapeau vert est cliqué
aller à position aléatoire
répéter indéfiniment
    si <touche le [Héros] ?> alors
        ajouter 1 à score
        aller à position aléatoire
```

**Ennemi** : deux scripts qui tournent en même temps. L'un le fait glisser au hasard ; l'autre, s'il touche le Héros, fait `ajouter -1 à score` et `dire Attrapé ! pendant 1 secondes`.

**Scène** : `mettre score à 0` au démarrage.

## 5. Ajouter ses dessins

| Quoi | Comment |
|---|---|
| Un nouveau sprite | Survoler le **bouton chat** en bas à droite, puis l'icône **flèche vers le haut** (« Importer un sprite »). Choisir un `sprite_XX.png`, ou un `.sprite3` qui arrive avec son programme. |
| Un costume de plus (animation) | Sélectionner le sprite, onglet **Costumes**, survoler le bouton en bas à gauche, puis **Importer** |
| Un fond | Survoler le bouton en bas à droite de la scène, puis **Importer** |
| Sa voix comme bruitage | Onglet **Sons**, bouton en bas à gauche, puis **Enregistrer**. Ensuite, le bloc `jouer le son … jusqu'au bout` (Son, rose) |
| Copier un programme vers un autre sprite | Glisser le script sur l'icône de l'autre sprite, en bas à droite |

Taille d'un sprite : le champ **Taille** sous la scène (100 = taille normale).

## 6. Défis, du plus simple au plus dur

1. **Plus vite !** Dans le Héros, remplacer les `8` par `15`.
2. **Ma voix.** Enregistrer « Miam ! » dans l'objet, et ajouter `jouer le son Miam` juste après `ajouter 1 à score`.
3. **Il parle.** Au début du Héros, ajouter `dire Bonjour ! pendant 2 secondes` (Apparence, violet).
4. **Il marche pour de vrai.** Importer un 2e dessin du héros (jambes différentes) comme costume : `costume suivant` l'anime déjà.
5. **Un deuxième objet.** Clic droit sur `Objet 1`, puis **dupliquer**, et lui donner un autre costume.
6. **L'ennemi accélère.** `glisser en 2 secondes` devient `glisser en 1 secondes`.
7. **Gagné !** Dans la Scène, sous `mettre score à 0`, ajouter :
   ```
   attendre jusqu'à ce que <(score) > 9>      (Contrôle + Opérateurs + Variables)
   dire Gagné !  (ou basculer sur un arrière-plan « Bravo »)
   stop [tout]
   ```
8. **Chrono.** Utiliser le bloc `chronomètre` (Capteurs) pour afficher le temps.

## 7. Les pièges classiques

- **« Ça ne marche pas »** : on a oublié de cliquer sur le drapeau vert, ou de cliquer sur la scène avant les flèches.
- **« Mon code a disparu »** : on a sélectionné un autre sprite (voir la zone en bas à droite).
- **Un bloc flotte tout seul**, sans être emboîté : il ne fait rien. Il doit être *collé* sous un chapeau.
- **Le héros est à l'envers** : il manque `fixer le sens de rotation gauche-droite`.
- **Un sprite est trop gros ou trop petit** : régler la Taille sous la scène.
- **On a tout cassé** : Modifier, puis **Restaurer** (annule une suppression), ou recharger le `.sb3` d'origine.

## 8. À essayer (15 min)

1. Ouvrir `jeux/demo-complete.sb3`, cliquer sur le drapeau vert, puis sur la scène, et jouer avec les flèches.
2. Cliquer sur `Héros`, lire sa note jaune, changer `8` en `15` et rejouer.
3. Faire les défis 2 (son) et 3 (dire).
4. Importer un `sprite_XX.png` depuis `out/` comme nouveau sprite.
5. Sauvegarder sur ton ordinateur.

Si ces 5 étapes passent, tu es prêt.
