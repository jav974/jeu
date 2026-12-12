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
uv sync                  # une fois : Python + OpenCV dans .venv/
uv run d2j-editeur       # ouvre http://127.0.0.1:8765/web/editeur.html
```

Dans la page : **📷 Ajouter une photo de dessin**, choisir un héros, jouer avec les flèches, puis **💾 Télécharger mon jeu**.

---

## L'éditeur de jeu : `d2j-editeur` + `web/editeur.html`

```bash
uv run d2j-editeur                         # sert le projet, détoure les photos envoyées, ouvre le navigateur
uv run d2j-editeur --out mon-jeu           # autre dossier de dessins (créé s'il n'existe pas), page vierge
uv run d2j-editeur --port 9000 --sans-navigateur
```

Ce qu'on peut faire dans la page :
- **📷 Ajouter une photo de dessin** : la photo est détourée par le serveur local et le dessin apparaît dans « Mes dessins » (HEIC de l'iPhone accepté) ;
- **rôles** : héros (plusieurs dessins = animation de marche), objets à attraper, ennemis à éviter, décor ;
- **type de jeu** : 🎯 Attrape (vue de dessus) ou 🏃 Plateforme (gravité, saut) ;
- **règles** « Quand [le héros touche un objet / un ennemi / le score atteint n] → effets » (points, vies, son, confettis, tremblement, grandir, accélérer, un ennemi de plus, gagné…) ;
- **réglages** (vitesse, tailles, nombre d'ennemis, vies, saut) et **bruitages enregistrés au micro** ;
- **style 👾 pixel art** : tout le jeu passe en gros pixels, avec la taille des pixels, la palette (couleurs du dessin, console 8 bits, Game Boy) et un contour au choix ;
- **💾 Télécharger mon jeu** : un seul fichier HTML qui contient tout et marche partout hors ligne.

Le fichier téléchargé contient le moteur, les dessins et les sons : on peut le donner à Claude (ou à un autre assistant) pour lui demander des ajouts, par exemple « un boss à 20 points qu'il faut toucher 3 fois », « un chrono de 60 secondes » ou « un niveau 2 ».

Sous le capot :
- **Serveur** (`src/dessin2jeu/editeur.py`) : fichiers statiques depuis la racine du projet + `POST /api/detourer` (corps = la photo, en-tête `X-Filename`). La photo est rangée dans `photos/`, détourée dans le dossier `--out`, et le manifeste est réécrit. Réponse : `{name, mode, sprites, decor, warnings}`.
- **Page** (`web/editeur.html`) : le moteur est dans `<script id="engine">` (`window.D2J` : `Game`, `play`, `EFFECTS`, `CONDITIONS`), l'interface en dessous. Le jeu en cours (rôles, règles, réglages, voix) est sauvegardé dans le `localStorage`, une sauvegarde par dossier de dessins.
- **Moteur** : canvas 960×540, collisions au pixel (masque alpha), règles déclenchées une fois par contact, sons synthétisés ou voix enregistrée, état « prêt » jusqu'à la première touche.
- **Pixel art** (dans le moteur, sans serveur ni IA) : pour chaque gros pixel, 5×5 points du dessin votent pour la couleur la plus proche de la palette, et les traits foncés votent plus fort pour que les contours fins survivent. Ensuite viennent la transparence nette, un contour d'un pixel et un agrandissement sans lissage. Palette « couleurs du dessin » = k-means (8 couleurs par dessin, 16 pour un décor). Le fond par défaut est tramé (Bayer 4×4) avec les palettes imposées. Le monde est dessiné sur une petite image calée sur la grille, puis agrandie ; le score et les textes restent nets. En pixel art, les collisions se font sur l'image en pixels affichée. Résultats mis en cache par dessin, taille et palette.
- **Export** : le moteur est recopié avec les images et les sons en dataURL, dans un fichier HTML autonome (environ 4 Mo).
- **Test de bout en bout** dans un Chrome invisible (puppeteer-core) : démarrage, déplacement, règles, gagné, plateforme, pixel art, absence de traînée à l'écran, nouvelle règle, envoi d'une photo, export, puis lancement du jeu exporté. Le serveur doit tourner sur le port 8765.
  ```bash
  (cd tools/scratch-check && npm install)                   # une fois
  node tools/scratch-check/editeur-test.js /tmp/captures    # captures d'écran dans le dossier donné
  ```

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
2. Plus d'effets et de conditions dans l'éditeur : chrono, niveau 2, boss, objets qui tombent du ciel.
3. Emballer le parcours en skills Claude Code.
4. Styles IA (cartoon, img2img).

## Crédits

Les dessins d'exemple de `samples/raw/` viennent de Wikimedia Commons, sous licences libres : auteurs et licences dans [samples/README.md](samples/README.md).
