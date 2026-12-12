# Exemple : « La fée et les zèbres »

Un petit jeu de plateforme qui montre ce que sait faire le moteur : deux niveaux (une prairie qui défile, puis le repaire du boss), une boule de feu, un oiseau qui vole, un ennemi qui poursuit, un boss qui saute et tire, un écran titre, de la musique et des feuilles qui tombent.

```bash
uv run d2j-editeur --sans-navigateur &
curl -s -X POST http://127.0.0.1:8765/api/jeux -d '{"depuis":"exemples/demo","nom":"demo"}'   # copie dans mes-jeux/demo
open "http://127.0.0.1:8765/web/jouer.html?jeu=demo"
```

## Les dessins

Détourés avec `d2j-detourer` à partir des dessins de `samples/raw/` (Wikimedia Commons) :

| Fichier | Dessin d'origine | Auteur | Licence |
|---|---|---|---|
| `fee.png` | [Child's Drawing of the Tooth Fairy](https://commons.wikimedia.org/wiki/File:Child%27s_Drawing_of_the_Tooth_Fairy.jpg) | Eden | CC BY 2.0 |
| `banane.png` | [Child's drawing of a happy banana in the sun](https://commons.wikimedia.org/wiki/File:Child%27s_drawing_of_a_happy_banana_in_the_sun_-_barnebanantegning.jpg) | Øyvind Holmstad | CC BY-SA 4.0 |
| `oiseau.png` | [Bluecrownedmotmot](https://commons.wikimedia.org/wiki/File:Bluecrownedmotmot.jpg) | Mitternacht90 | Domaine public |
| `bonhomme.png` | [Child art, mom](https://commons.wikimedia.org/wiki/File:Child_art,_mom.jpg) | Lexi, 3 ans | CC BY-SA 3.0 |
| `boule-de-feu.png` | [Boat](https://commons.wikimedia.org/wiki/File:Boat.png) (un morceau) | Lollerskates | Domaine public |
| `zebres.png` | [Bistr zebri](https://commons.wikimedia.org/wiki/File:Bistr_zebri.jpg) | Soli1705 | CC BY-SA 3.0 |

Les images détourées sont des adaptations, partagées sous les mêmes licences.
