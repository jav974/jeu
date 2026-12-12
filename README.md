# dessin2jeu

Des dessins sur papier transformés en jeu vidéo. On photographie un dessin, il est détouré automatiquement, on lui donne un rôle (héros, objet, ennemi, décor) et des règles, et on télécharge un jeu qui tient dans un seul fichier HTML.

```
photo(s) ──► détection du fond ──► détourage ──► nettoyage ──► style (optionnel) ──► jeu
             papier blanc,         masque alpha   recadrage,     pixel art             HTML autonome,
             ombre, grain                         contour,                             Scratch .sb3
                                                  taille
```

Tout tourne en local, sans compte ni IA : Python 3.13 + OpenCV pour le détourage, un moteur canvas en JavaScript pour le jeu.

## Démarrage rapide

```bash
uv sync                          # une fois : Python + OpenCV dans .venv/
uv run d2j-editeur               # ouvre http://127.0.0.1:8765/web/editeur.html
```

Dans la page : **📷 Ajouter une photo de dessin**, choisir un héros, jouer avec les flèches, puis **💾 Télécharger mon jeu**.

Pour voir tout ce que le moteur sait faire, le jeu d'exemple [`exemples/demo/`](exemples/demo/) (niveaux, combat, boss, musique, écrans) : dans le menu des jeux, « 📦 Copier l'exemple », ou `curl -s -X POST http://127.0.0.1:8765/api/jeux -d '{"depuis":"exemples/demo"}'`.

### Avec Claude Code

Le dépôt contient des skills (`.claude/skills/`) pour créer un jeu **en discutant**, sans vocabulaire technique : « je veux que ma fée lance des boules de feu », « un boss à la fin », « un niveau avec de la lave ». Ouvrir Claude Code dans le dossier du projet et parler de son jeu ; le skill `jeu` sert de point d'entrée, puis `perso`, `combat`, `niveau`, `sons`, `ecrans`, `effets` et `invente` (une mécanique nouvelle, écrite en module). Claude modifie `jeu.json`, vérifie le jeu dans un navigateur invisible, et les pages ouvertes se mettent à jour toutes seules.

---

## Un jeu = un dossier

```
mes-jeux/<nom>/
  jeu.json        tout le jeu : persos, règles, réglages, combat, niveaux, écrans, sons, musique, style
  images/         dessins propres au jeu (studio, PNG déposés)
  sons/           voix enregistrées
  modules/        idées propres au jeu, en JavaScript (optionnel)
```

`mes-jeux/` n'est pas suivi par git. Le format complet est décrit dans [docs/JEU-JSON.md](docs/JEU-JSON.md), les modules dans [docs/MODULES.md](docs/MODULES.md). Toutes les pages relisent `jeu.json` et les modules toutes les secondes : un changement fait à la main, dans une autre page ou par Claude s'affiche aussitôt.

## Les pages : `d2j-editeur`

```bash
uv run d2j-editeur                         # sert le projet, détoure les photos envoyées, ouvre le navigateur
uv run d2j-editeur --jeu mon-jeu           # ouvre directement ce jeu
uv run d2j-editeur --out autres-dessins    # autre dossier de dessins détourés
uv run d2j-editeur --port 9000 --sans-navigateur
```

Les onglets en haut de chaque page (`?jeu=<nom>` dans l'adresse) :

| Page | Ce qu'on y fait |
|---|---|
| ✏️ `editeur.html` | photos de dessins (détourées par le serveur), rôles (héros, objets, ennemis, boss, décor, animations, arme, projectile), type (vue de dessus ou plateforme), règles « quand → alors », combat, style pixel art, ambiance, écrans, réglages, voix enregistrées, téléchargement |
| 🧑‍🎨 `studio.html` | retoucher un dessin (retourner, tourner, recadrer, contour autocollant, couleurs, gomme, crayon, pixel art), variantes de couleurs, animations image par image, aperçu en mouvement, enregistrement dans le jeu |
| 🔊 `sons.html` | un bruitage pour chaque moment (tout prêt, modifié, fabriqué, ou sa voix), fabrique de bruitages, musiques toutes prêtes, composition sur une grille de notes, musique par niveau et pour le boss |
| 🗺️ `niveaux.html` | niveaux peints case par case (murs, plateformes, piques, eau, porte, départ, objets, ennemis, boss, cœurs), plusieurs écrans qui défilent, décor et musique par niveau, test immédiat |
| 🎮 `jouer.html` | le jeu en grand, plein écran, avec son écran titre |

Ce que sait faire le moteur (`web/moteur/`, sans dépendance) :
- deux types de jeu : vue de dessus et plateforme (gravité, plateformes fines, trous, caméra qui suit le héros) ;
- niveaux en cartes de cases, portes, pièges, cœurs ; boss avec barre de vie ;
- combat : épée (coup en arc, le dessin de l'arme tourne), tir (le dessin devient projectile), PV, recul, clignotement ; ennemis qui se promènent, patrouillent, poursuivent, fuient, foncent, volent, sautent ou tirent ;
- règles « quand → alors » : une dizaine de conditions et une trentaine d'effets (points, vies, particules, tremblement, ralenti, power-ups, boss, niveau suivant…) ;
- particules, météo, sons synthétisés ou enregistrés, musiques en séquenceur ;
- écran titre, pause, game over et victoire personnalisables ;
- style pixel art : pour chaque gros pixel, 5×5 points du dessin votent pour la couleur la plus proche de la palette (les traits foncés votent plus fort pour que les contours fins survivent), puis transparence nette, contour d'un pixel et agrandissement sans lissage ; palette « couleurs du dessin » par k-means, ou palettes console et Game Boy avec tramage Bayer ; le monde est dessiné sur une petite image calée sur la grille ; collisions sur l'image affichée ;
- collisions au pixel (masque alpha) ;
- modules maison : nouveaux effets, conditions et crochets (`update`, `draw`, `hud`, `event`), rechargés à chaud.

Le jeu téléchargé est **un seul fichier HTML** (moteur, modules, dessins et sons en dataURL, environ 4 Mo) qui marche hors ligne.

Serveur (`src/dessin2jeu/editeur.py`) : fichiers statiques depuis la racine du projet, sans cache, et une petite API :

| Requête | Effet |
|---|---|
| `GET /api/jeux` | liste des jeux |
| `POST /api/jeux` `{titre, depuis?, nom?}` | crée un jeu (vide, ou copie de `depuis`, ex. `exemples/demo`) |
| `PUT /api/jeux/<nom>` | enregistre `jeu.json` |
| `POST /api/jeux/<nom>/fichier?chemin=images/x.png` | enregistre un fichier du jeu (images, sons, modules) |
| `GET /api/jeux/<nom>/fichiers?dossier=images` | liste les fichiers d'un dossier du jeu |
| `POST /api/detourer` (corps = la photo, en-tête `X-Filename`) | range la photo dans `photos/`, la détoure dans `--out`, réécrit le manifeste |

## Vérifier

Le serveur doit tourner sur le port 8765 ; les tests utilisent un Chrome invisible (puppeteer-core) et n'interfèrent pas avec l'écran.

```bash
(cd tools/scratch-check && npm install)                   # une fois
node tools/scratch-check/verifier.js <nom>                # un jeu : problèmes du jeu.json, partie jouée par un robot, chaque niveau, captures
NODE_PATH=tools/scratch-check/node_modules node tools/scratch-check/editeur-test.js /tmp/captures   # l'éditeur de bout en bout
```

Le test de bout en bout crée un jeu jetable et vérifie : démarrage, déplacement, règles, gagné, plateforme, pixel art, réglages en direct, `jeu.json` modifié sur le disque, combat (épée et tir), absence de traînée à l'écran, niveaux (porte, boss, victoire), nouvelle règle, envoi d'une photo, export, puis lancement du jeu exporté.

## Bien photographier un dessin

- **un élément par feuille**, feuille blanche, avec de l'espace autour ;
- contour **au feutre**, couleurs franches, dessin assez grand (au moins une demi-feuille) ;
- photo prise d'au-dessus, la feuille posée sur une **table plus foncée** qu'elle, sans ombre ;
- bonus : le héros dessiné 2 fois avec les jambes dans une autre position, pour une marche animée.

Pièges : ombre ou fond gris sur la photo, dessins trop petits ou trop pâles, éléments qui se touchent sur la feuille.

## Détourage : `d2j-detourer`

```bash
uv run d2j-detourer photo1.jpg photo2.jpg -o out/         # un dossier par photo
uv run d2j-detourer samples/raw/* -o out/ --autocollant 8 # contour blanc façon autocollant
```

Pour chaque photo, `out/<nom>/` contient :
- `sprite_01.png`, `sprite_02.png`… : un PNG transparent par élément dessiné, le plus gros en premier ;
- ou `decor.png` si le dessin remplit la feuille (scène peinte) ;
- `debug.jpg` : une planche de contrôle (feuille détectée | papier blanchi + numéros | encre | sprites sur damier) ;
- `report.json` : feuille trouvée, redressement, couverture, avertissements.

Les réglages se font avec `--seuil` (sensibilité aux traits pâles), `--regroupement` (distance pour qu'un trait rejoigne un objet), `--taille-min` et `--taille-sprite`. `--help` donne le détail.

Comment ça marche : feuille = zone claire et peu saturée (redressée si c'est un quadrilatère) ; éclairage du papier estimé case par case puis neutralisé (ombres, papier gris) ; encre = tout ce qui s'écarte du papier ; traits proches regroupés ; intérieur bouché ; petits fragments en bordure écartés (table, mur, scotch).

**Résultats sur `samples/`** : bons sur un feutre ou des crayons de couleur sur feuille blanche, y compris sur papier ligné, en scan comme en photo redressée. Les scènes peintes sont bien envoyées en décor.

**Limites connues** :
- des éléments qui se touchent (soleil et banane, personnages posés sur une ligne de sol) sortent en **un seul sprite** ;
- avec de grandes ombres colorées sur la feuille, un peu de fond reste sur le sprite ;
- les traits de crayon très fins et pâles sont partiellement perdus ; les petits textes sont souvent écartés ;
- un mur ou une table de la même couleur que le papier est pris pour la feuille.

## Bac à sable : `web/index.html`

```bash
uv run d2j-detourer photos/*.jpg -o out/   # écrit aussi out/manifest.js
open web/index.html                        # aucun serveur nécessaire
```

- Tous les sprites et décors de `out/` sont listés à droite. Un clic choisit le héros, **Maj + clic** ajoute des costumes, qui s'enchaînent alors pendant la marche.
- Commandes : flèches (ou ZQSD / WASD) pour bouger, Espace pour sauter, R pour retourner le dessin. Avec un seul costume, le personnage se dandine quand il marche et « respire » à l'arrêt.
- On peut **glisser des PNG** sur la page.
- Réglages : taille, vitesse, cadence des costumes. Un clic sur un décor le met en fond.
- `?out=autre/dossier/` pour pointer vers un autre dossier de sortie.

## Export Scratch 3 : `d2j-scratch`

```bash
# le minimum : un héros qui bouge avec les flèches, sur un ciel et une prairie
uv run d2j-scratch --heros out/<dessin>/sprite_01.png -o jeux/mon-jeu.sb3

# le jeu complet : 2 costumes (marche), décor, objet à attraper, ennemi, score
uv run d2j-scratch --heros a.png --heros b.png --decor out/<scene>/decor.png \
                   --objet etoile.png --ennemi dragon.png -o jeux/mon-jeu.sb3 --sprite3 jeux/sprites/
```

- Le `.sb3` s'ouvre dans Scratch (Desktop, installé via `brew install --cask scratch`, ou en ligne) avec **Fichier**, puis **Charger depuis votre ordinateur**.
- Chaque script porte une note en français qui explique ce qu'il fait et quoi essayer.
- `--sprite3` exporte aussi chaque sprite avec son programme, à importer dans n'importe quel projet.
- Exemples déjà générés : `jeux/fee-simple.sb3` et `jeux/demo-complete.sb3`.
- **Vérification automatique** avec le moteur officiel (scratch-vm, installé dans `tools/scratch-check/`) : chargement, drapeau vert, flèches simulées, le héros doit bouger.
  ```bash
  (cd tools/scratch-check && npm install)   # une fois
  NODE_PATH=tools/scratch-check/node_modules node tools/scratch-check/check.js jeux/*.sb3
  ```
- Pour les tests pilotés à la main, `tools/scratch-check/hold.swift` maintient une touche : `swiftc hold.swift -o hold && ./hold 123 1.0`.

Prise en main de Scratch : [docs/GUIDE-SCRATCH.md](docs/GUIDE-SCRATCH.md).

## Briques et pistes

| Étape | Sans IA (rapide, hors ligne) | Avec IA (plus tard) |
|---|---|---|
| Détection du fond | Couleur du papier estimée sur les bords, correction de l'éclairage et des ombres (OpenCV) | — |
| Détourage | Seuillage sur le papier + contour principal + bouchage des trous | `rembg` / modèles de segmentation |
| Nettoyage | Recadrage serré, marge, redimensionnement, contour blanc façon autocollant | — |
| Découpe | Plusieurs dessins sur une feuille donnent plusieurs sprites | — |
| Style pixel art | Fait : vote par gros pixel + palette réduite + tramage | img2img |
| Style cartoon / autres | Postérisation, contours renforcés | Transfert de style (img2img contrôlé) |
| Export | Fait : HTML autonome, Scratch `.sb3` / `.sprite3`. Piste : assets GDevelop | — |

Prochaines étapes :
1. Séparer les éléments qui se touchent sur la feuille (segmentation IA).
2. Styles IA (cartoon, img2img).
3. Plus de types de jeu (course, vue de dessus avec salles reliées).

## Liens utiles

Avant d'utiliser une ressource, lire sa licence : **CC0** = libre sans condition ; **CC BY** = libre en citant l'auteur (dans un fichier `CREDITS` ou l'écran titre) ; « gratuit » ne veut pas toujours dire réutilisable dans un jeu partagé.

### Images 2D, pixel art, icônes

| Site | Ce qu'on y trouve |
|---|---|
| [Kenney](https://kenney.nl/assets) | des milliers de sprites, tuiles, interfaces, sons et modèles 3D, tout en CC0 |
| [OpenGameArt](https://opengameart.org) | sprites, tuiles, musiques et bruitages libres (licence indiquée sur chaque page) |
| [itch.io : ressources gratuites](https://itch.io/game-assets/free) | packs de pixel art, personnages, décors, interfaces faits par des indépendants |
| [CraftPix : gratuits](https://craftpix.net/freebies/) | packs 2D (personnages, décors, tuiles) |
| [game-icons.net](https://game-icons.net) | plus de 4 000 icônes de jeu (CC BY) |
| [Lospec : palettes](https://lospec.com/palette-list) | les palettes de couleurs du pixel art et des vieilles consoles |

### 3D, textures, animation

| Site | Ce qu'on y trouve |
|---|---|
| [Poly Haven](https://polyhaven.com) | modèles, textures et ciels HDRI en CC0, de très bonne qualité |
| [ambientCG](https://ambientcg.com) | textures PBR (bois, pierre, métal…) en CC0 |
| [Quaternius](https://quaternius.com) | packs de modèles low poly animés en CC0 |
| [Poly Pizza](https://poly.pizza) | moteur de recherche de modèles low poly libres |
| [Sketchfab](https://sketchfab.com) | énorme bibliothèque 3D (filtrer « téléchargeable » et vérifier la licence) |
| [Mixamo](https://www.mixamo.com) | animations de personnages 3D (marche, saut, combat), avec un compte Adobe gratuit |

### Sons et musique

| Site | Ce qu'on y trouve |
|---|---|
| [sfxr.me](https://sfxr.me) | fabrique de bruitages rétro dans le navigateur (saut, pièce, explosion…) |
| [ChipTone](https://sfbgames.itch.io/chiptone) | fabrique de bruitages, plus de réglages |
| [Bfxr](https://www.bfxr.net) | fabrique de bruitages rétro, version étendue de sfxr |
| [BeepBox](https://www.beepbox.co) | composer une musique chiptune dans le navigateur, très simple |
| [Freesound](https://freesound.org) | des centaines de milliers de sons enregistrés (CC0 ou CC BY selon le son) |
| [Pixabay : bruitages](https://pixabay.com/sound-effects/) et [musiques](https://pixabay.com/music/) | sons et musiques libres d'usage |
| [Incompetech](https://incompetech.com/music/royalty-free/) | musiques de Kevin MacLeod (CC BY), classées par ambiance |
| [Sonniss : GDC Game Audio Bundle](https://sonniss.com/gameaudiogdc) | des dizaines de Go de bruitages professionnels offerts chaque année |

### Logiciels

| Logiciel | Pour quoi faire |
|---|---|
| [Piskel](https://www.piskelapp.com) | pixel art et animations dans le navigateur, idéal pour commencer |
| [Lospec Pixel Editor](https://lospec.com/pixel-editor) | pixel art dans le navigateur |
| [Aseprite](https://www.aseprite.org) (payant) / [LibreSprite](https://libresprite.github.io) (gratuit) | la référence du pixel art et des animations image par image |
| [Krita](https://krita.org) | peinture et dessin numérique |
| [Blender](https://www.blender.org) | modélisation, animation et rendu 3D |
| [Tiled](https://www.mapeditor.org) / [LDtk](https://ldtk.io) | éditeurs de niveaux en tuiles |
| [Audacity](https://www.audacityteam.org) | enregistrer et retoucher des sons |
| [Bosca Ceoil](https://boscaceoil.net) | composer de la musique de jeu, très simple |

### Moteurs de jeu

| Moteur | En deux mots |
|---|---|
| [Scratch](https://scratch.mit.edu) | blocs à assembler, pour débuter (export `.sb3` fourni par `d2j-scratch`) |
| [GDevelop](https://gdevelop.io) | jeux 2D sans code, avec des événements « quand… alors… » |
| [PICO-8](https://www.lexaloffle.com/pico-8.php) | console imaginaire rétro, petits jeux en Lua (payant) |
| [Godot](https://godotengine.org) | moteur 2D/3D complet, libre et gratuit |
| [Phaser](https://phaser.io) | jeux 2D en JavaScript dans le navigateur |
| [LÖVE](https://love2d.org) | jeux 2D en Lua, minimaliste |

### Apprendre et s'inspirer

| Site | Ce qu'on y trouve |
|---|---|
| [Game Maker's Toolkit](https://www.youtube.com/@GMTK) | vidéos sur le game design : pourquoi tel jeu est agréable à jouer |
| [Red Blob Games](https://www.redblobgames.com) | explications interactives : grilles, recherche de chemin, génération de cartes |
| [Game Programming Patterns](https://gameprogrammingpatterns.com) | livre gratuit sur l'architecture du code d'un jeu |
| [GDC Vault : gratuit](https://gdcvault.com/free) | conférences de développeurs de jeux |
| [Google Fonts](https://fonts.google.com) | polices libres pour les titres et l'interface |
| [itch.io : game jams](https://itch.io/jams) / [Ludum Dare](https://ldjam.com) | concours où l'on fait un jeu en un week-end, sur un thème |

## Crédits

Les dessins d'exemple de `samples/raw/` viennent de Wikimedia Commons, sous licences libres : auteurs et licences dans [samples/README.md](samples/README.md). Ceux du jeu d'exemple en sont détourés : [exemples/demo/README.md](exemples/demo/README.md).
