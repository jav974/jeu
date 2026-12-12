# Échantillons de test

Des dessins d'enfants sous licence libre, récupérés sur Wikimedia Commons, pour mettre au point la détection du fond et le détourage.
Les originaux sont dans `raw/`. Les crédits et licences sont listés en bas de ce fichier (obligatoires pour les images en CC BY et CC BY-SA).

## Classement par cas de test

### A. Personnage ou objet sur papier blanc, photographié : le cas visé
| Fichier | Ce qu'il permet de tester |
|---|---|
| `child-s-drawing-of-the-tooth-fairy.jpg` | **Héros idéal** : feutre, couleurs franches, une seule figure, photo légèrement de biais |
| `child-s-drawing-of-a-happy-banana-in-the-sun-barne.jpg` | 2 sprites (banane et soleil), papier scotché au mur, ombres, crayon de couleur pâle |
| `child-s-drawing-a.jpg` | **Découpe multi-sprites** : 4 personnages sur une feuille, posée sur du bois |
| `a-child-s-drawing-of-a-house-with-an-apple-tree.jpg` | Papier découpé en forme irrégulière sur du bois : détection de la feuille |

### B. Cas difficiles
| Fichier | Difficulté |
|---|---|
| `barnetegninger-02.jpg` | Traits fins rouges au crayon, beaucoup d'éléments séparés, du texte manuscrit |
| `barnetegninger-03.jpg` | Traits fins, grands éléments (arc-en-ciel, château) et texte |
| `a-childs-drawing.jpg` | Couleurs très pâles, cadre dessiné, texte |
| `barnetegninger-01.jpg` | Photo « lifestyle » : perspective, mains, ombres fortes. Limite du système, à rejeter proprement |
| `art-of-gabrielle-when-she-was-5.jpg` | Fonds colorés derrière chaque figure, photo de biais |
| `autoportrait-enfant-3-ans.jpg` | Traits de crayon très fins et pâles ; nappe à motifs autour de la feuille ; écriture visible par transparence |
| `bluecrownedmotmot.jpg` | Oiseau aux crayons de couleur sur **papier ligné** : les lignes ne doivent pas être prises pour le dessin |
| `child-art-aged-4-5-person-1.png` | **Papier jaunâtre**, un seul trait rose très fin, forme ouverte (les bras sortent du personnage) |
| `bunnydumpy.jpg` | Feuille punaisée sur du liège devant un mur, ombre. Dessin pleine page : le lapin touche les œufs, donc détourage IA nécessaire |

### C. Témoin facile (dessin numérique, fond blanc pur)
| Fichier | Usage |
|---|---|
| `boat.png` | Doit marcher à coup sûr ; sert de test de non-régression |
| `child-art-mom.jpg` | Scan, feutre sur fond blanc ; 3 éléments séparés (texte « Mom », personnage, herbe) : test simple de découpe |

### D. Scènes peintes pleine page, donc des décors plutôt que des sprites
| Fichier | Usage |
|---|---|
| `6-years-old-kid-drawings-of-crayon-drawings-of-rhi.jpg` | Arrière-plan, et test du recadrage de décor |
| `bistr-medved.jpg`, `bistr-zebri.jpg` | Arrière-plans peints ; le détecteur doit dire « pas de fond papier » |
| `chameleon-and-hummingbird.jpg` | Arrière-plan, ou détourage IA d'un sujet dans une scène (caméléon, colibri) |

### Rejeté
- `chat.jpg` : dessin numérique flou sur fond rouge, sans intérêt pour le test.
- `child-art-aged-2-5-blue-fish-large-and-small.png` : gribouillis d'un enfant de 2 ans et demi, inutilisable comme sprite.

Les fichiers rejetés restent dans `raw/` : ils peuvent servir à vérifier que l'outil refuse proprement.

Non récupérés (Wikimedia a bloqué les téléchargements répétés) : lapin et arc-en-ciel, sapin de Noël, « Creativity by the 6 year old boy », « Child's drawing ».

## Crédits et licences

Toutes les images viennent de Wikimedia Commons. Pour les CC BY et CC BY-SA : citer l'auteur et la licence, et partager les dérivés sous la même licence (pour les CC BY-SA).

| Fichier | Auteur | Licence | Source |
|---|---|---|---|
| `6-years-old-kid-drawings-of-crayon-drawings-of-rhi.jpg` | MrAlanKoh | CC0 | [Commons](https://commons.wikimedia.org/wiki/File:6_years_old_kid_drawings_of_crayon_drawings_of_rhinoceros_in_the_Safari_Park.jpg) |
| `a-child-s-drawing-of-a-house-with-an-apple-tree.jpg` | Øyvind Holmstad | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:A_child%27s_drawing_of_a_house_with_an_apple_tree.jpg) |
| `a-childs-drawing.jpg` | Treze70 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:A_childs_drawing.jpg) |
| `art-of-gabrielle-when-she-was-5.jpg` | Julie Kertesz from Paris neighbourhood, | CC BY 2.0 | [Commons](https://commons.wikimedia.org/wiki/File:Art_of_Gabrielle_when_she_was_5.jpg) |
| `autoportrait-enfant-3-ans.jpg` | User:Aratal | CC BY-SA 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Autoportrait_-_enfant_-_3_ans.jpeg) |
| `barnetegninger-01.jpg` | Øyvind Holmstad | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Barnetegninger_01.jpg) |
| `barnetegninger-02.jpg` | Øyvind Holmstad | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Barnetegninger_02.jpg) |
| `barnetegninger-03.jpg` | Øyvind Holmstad | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Barnetegninger_03.jpg) |
| `bistr-medved.jpg` | Soli1705 | CC BY-SA 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Bistr_medved.jpg) |
| `bistr-zebri.jpg` | Soli1705 | CC BY-SA 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Bistr_zebri.jpg) |
| `bluecrownedmotmot.jpg` | Mitternacht90 | Public domain | [Commons](https://commons.wikimedia.org/wiki/File:Bluecrownedmotmot.jpg) |
| `boat.png` | Lollerskates | Public domain | [Commons](https://commons.wikimedia.org/wiki/File:Boat.png) |
| `bunnydumpy.jpg` | ILOVEKATIEEE123 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:BUNNYDUMPY.jpg) |
| `chameleon-and-hummingbird.jpg` | Mahesz | Public domain | [Commons](https://commons.wikimedia.org/wiki/File:Chameleon_and_hummingbird.jpg) |
| `chat.jpg` | fr:User:Declic | Public domain | [Commons](https://commons.wikimedia.org/wiki/File:Chat.jpg) |
| `child-art-aged-2-5-blue-fish-large-and-small.png` | — | CC BY-SA 2.5 | [Commons](https://commons.wikimedia.org/wiki/File:Child_Art_Aged_2.5_Blue_Fish_Large_and_Small.png) |
| `child-art-aged-4-5-person-1.png` | — | CC BY-SA 2.5 | [Commons](https://commons.wikimedia.org/wiki/File:Child_Art_Aged_4.5_Person_1.png) |
| `child-art-mom.jpg` | Lexi, 3 years old | CC BY-SA 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Child_art,_mom.jpg) |
| `child-s-drawing-a.jpg` | Øyvind Holmstad | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Child%27s_drawing_A.JPG) |
| `child-s-drawing-of-a-happy-banana-in-the-sun-barne.jpg` | Øyvind Holmstad | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Child%27s_drawing_of_a_happy_banana_in_the_sun_-_barnebanantegning.jpg) |
| `child-s-drawing-of-the-tooth-fairy.jpg` | Eden | CC BY 2.0 | [Commons](https://commons.wikimedia.org/wiki/File:Child%27s_Drawing_of_the_Tooth_Fairy.jpg) |
