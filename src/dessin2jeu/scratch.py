"""Génère un projet Scratch 3 (.sb3) jouable à partir de sprites détourés.

Le projet contient :
  - un décor (le dessin pleine page choisi, ou un ciel et une prairie par défaut) ;
  - le héros, déjà programmé pour bouger avec les flèches (un costume par image fournie) ;
  - en option, des objets à attraper (score +1) et des ennemis qui se promènent (score -1).
Chaque script porte un commentaire en français qui explique ce qu'il fait.

Usage :
  uv run d2j-scratch --heros out/fee/sprite_01.png -o jeu.sb3
  uv run d2j-scratch --heros a.png --heros b.png --decor out/x/decor.png \\
                     --objet etoile.png --ennemi dragon.png -o jeu.sb3 --sprite3 exports/

Format : un .sb3 est un zip contenant project.json et les images, nommées par leur md5.
Les images sont en « bitmapResolution 2 » (2 pixels d'image = 1 unité de scène 480×360).
"""

from __future__ import annotations

import argparse
import hashlib
import itertools
import json
import zipfile
from pathlib import Path

import cv2
import numpy as np

STAGE_W, STAGE_H = 480, 360
HERO_PX, OBJECT_PX, ENEMY_PX = 240, 120, 170   # plus grand côté des images (en px, résolution 2)
HERO_NAME = "Héros"
SCORE_ID, SCORE_NAME = "d2j-score", "score"


# --------------------------------------------------------------------------- images

def _png(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", img)
    if not ok:
        raise ValueError("encodage PNG impossible")
    return buf.tobytes()


def load_sprite_image(path: Path, max_side: int) -> np.ndarray:
    img = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if img is None:
        raise ValueError(f"image illisible : {path}")
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGRA)
    elif img.shape[2] == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
    s = max_side / max(img.shape[:2])
    if s != 1:
        img = cv2.resize(img, (max(1, round(img.shape[1] * s)), max(1, round(img.shape[0] * s))),
                         interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
    return img


def load_backdrop(path: Path | None) -> np.ndarray:
    W, H = STAGE_W * 2, STAGE_H * 2
    if path is None:  # ciel + prairie
        img = np.zeros((H, W, 3), np.float32)
        horizon = int(H * 0.45)
        t = np.linspace(0, 1, horizon)[:, None]
        img[:horizon] = (1 - t)[..., None] * np.array([255, 232, 207]) + t[..., None] * np.array([255, 247, 238])
        t = np.linspace(0, 1, H - horizon)[:, None]
        img[horizon:] = (1 - t)[..., None] * np.array([192, 239, 217]) + t[..., None] * np.array([146, 222, 185])
        return img.astype(np.uint8)
    img = cv2.imread(str(path), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError(f"image illisible : {path}")
    # remplissage façon « cover » du 480×360 (en résolution 2)
    s = max(W / img.shape[1], H / img.shape[0])
    img = cv2.resize(img, (round(img.shape[1] * s), round(img.shape[0] * s)), interpolation=cv2.INTER_AREA)
    y0, x0 = (img.shape[0] - H) // 2, (img.shape[1] - W) // 2
    return img[y0:y0 + H, x0:x0 + W]


class Assets:
    def __init__(self):
        self.files: dict[str, bytes] = {}

    def costume(self, name: str, img: np.ndarray) -> dict:
        data = _png(img)
        md5 = hashlib.md5(data).hexdigest()
        self.files[f"{md5}.png"] = data
        h, w = img.shape[:2]
        return {"name": name, "bitmapResolution": 2, "dataFormat": "png", "assetId": md5,
                "md5ext": f"{md5}.png", "rotationCenterX": w // 2, "rotationCenterY": h // 2}


# --------------------------------------------------------------------------- blocs

def num(v):   return [1, [4, str(v)]]
def pos(v):   return [1, [5, str(v)]]
def angle(v): return [1, [8, str(v)]]
def text(v):  return [1, [10, str(v)]]


class Blocks:
    """Petit constructeur de scripts Scratch 3 (format project.json)."""

    _ids = itertools.count(1)

    def __init__(self):
        self.blocks: dict[str, dict] = {}
        self.comments: dict[str, dict] = {}

    def _new(self, opcode, inputs=None, fields=None, shadow=False) -> str:
        bid = f"d2j-{next(self._ids)}"
        self.blocks[bid] = {"opcode": opcode, "next": None, "parent": None, "inputs": inputs or {},
                            "fields": fields or {}, "shadow": shadow, "topLevel": False}
        return bid

    def _link(self, ids: list[str], parent: str | None) -> str | None:
        for i, bid in enumerate(ids):
            self.blocks[bid]["parent"] = parent if i == 0 else ids[i - 1]
            self.blocks[bid]["next"] = ids[i + 1] if i + 1 < len(ids) else None
        return ids[0] if ids else None

    def _adopt(self, child: str, parent: str):
        self.blocks[child]["parent"] = parent

    # -- briques
    def op(self, opcode, **inputs) -> str:
        bid = self._new(opcode, inputs=inputs)
        for v in inputs.values():  # les blocs imbriqués ([2/3, id]) ont ce bloc pour parent
            if isinstance(v, list) and isinstance(v[1], str) and v[1] in self.blocks:
                self._adopt(v[1], bid)
        return bid

    def menu(self, opcode, field, value) -> list:
        mid = self._new(opcode, fields={field: [value, None]}, shadow=True)
        return [1, mid]

    def key_pressed(self, key: str) -> str:
        return self.op("sensing_keypressed", KEY_OPTION=self.menu("sensing_keyoptions", "KEY_OPTION", key))

    def touching(self, sprite: str) -> str:
        return self.op("sensing_touchingobject",
                       TOUCHINGOBJECTMENU=self.menu("sensing_touchingobjectmenu", "TOUCHINGOBJECTMENU", sprite))

    def if_(self, cond: str, body: list[str]) -> str:
        bid = self._new("control_if")
        self.blocks[bid]["inputs"]["CONDITION"] = [2, cond]
        self._adopt(cond, bid)
        self.blocks[bid]["inputs"]["SUBSTACK"] = [2, self._link(body, bid)]
        return bid

    def forever(self, body: list[str]) -> str:
        bid = self._new("control_forever")
        self.blocks[bid]["inputs"]["SUBSTACK"] = [2, self._link(body, bid)]
        return bid

    def score_change(self, by: int) -> str:
        bid = self.op("data_changevariableby", VALUE=num(by))
        self.blocks[bid]["fields"]["VARIABLE"] = [SCORE_NAME, SCORE_ID]
        return bid

    def score_set(self, value: int) -> str:
        bid = self.op("data_setvariableto", VALUE=text(value))
        self.blocks[bid]["fields"]["VARIABLE"] = [SCORE_NAME, SCORE_ID]
        return bid

    def script(self, x: int, y: int, body: list[str], comment: str | None = None) -> str:
        hat = self._new("event_whenflagclicked")
        self.blocks[hat].update(topLevel=True, x=x, y=y)
        self._link([hat, *body], None)
        if comment:
            cid = f"{hat}-c"
            self.blocks[hat]["comment"] = cid
            self.comments[cid] = {"blockId": hat, "x": x + 420, "y": y, "width": 300, "height": 170,
                                  "minimized": False, "text": comment}
        return hat


# --------------------------------------------------------------------------- cibles

def _target(name, costumes, blocks: Blocks, layer, x=0, y=0, rotation="left-right", variables=None) -> dict:
    return {"isStage": False, "name": name, "variables": variables or {}, "lists": {}, "broadcasts": {},
            "blocks": blocks.blocks, "comments": blocks.comments, "currentCostume": 0, "costumes": costumes,
            "sounds": [], "volume": 100, "layerOrder": layer, "visible": True, "x": x, "y": y, "size": 100,
            "direction": 90, "draggable": False, "rotationStyle": rotation}


def hero_target(costumes, step: int) -> dict:
    b = Blocks()
    b.script(0, 0, [
        b.op("motion_gotoxy", X=num(0), Y=num(-100)),
        b.op("motion_setrotationstyle"),
        b.forever([
            b.if_(b.key_pressed("right arrow"), [
                b.op("motion_pointindirection", DIRECTION=angle(90)),
                b.op("motion_changexby", DX=num(step)),
                b.op("looks_nextcostume"),
            ]),
            b.if_(b.key_pressed("left arrow"), [
                b.op("motion_pointindirection", DIRECTION=angle(-90)),
                b.op("motion_changexby", DX=num(-step)),
                b.op("looks_nextcostume"),
            ]),
            b.if_(b.key_pressed("up arrow"), [b.op("motion_changeyby", DY=num(step))]),
            b.if_(b.key_pressed("down arrow"), [b.op("motion_changeyby", DY=num(-step))]),
        ]),
    ], comment=("Quand on clique sur le drapeau vert : le héros se place en bas au milieu, puis, "
                "pour toujours, il regarde quelles flèches sont appuyées et se déplace.\n\n"
                f"À essayer : changer {step} pour aller plus vite ou plus lentement. "
                "« Costume suivant » fait l'animation de marche s'il y a plusieurs costumes."))
    # le champ STYLE du bloc « fixer le sens de rotation »
    for blk in b.blocks.values():
        if blk["opcode"] == "motion_setrotationstyle":
            blk["fields"]["STYLE"] = ["left-right", None]
    return _target(HERO_NAME, costumes, b, layer=10, y=-100)


def object_target(name, costumes, layer) -> dict:
    b = Blocks()
    b.script(0, 0, [
        b.op("motion_goto", TO=b.menu("motion_goto_menu", "TO", "_random_")),
        b.forever([
            b.if_(b.touching(HERO_NAME), [
                b.score_change(1),
                b.op("motion_goto", TO=b.menu("motion_goto_menu", "TO", "_random_")),
            ]),
        ]),
    ], comment=("Un objet à attraper : il apparaît n'importe où. Quand le héros le touche, "
                "le score augmente de 1 et l'objet réapparaît ailleurs.\n\n"
                "À essayer : ajouter un son (onglet Sons, enregistrer sa voix) avec « jouer le son »."))
    return _target(name, costumes, b, layer=layer, rotation="don't rotate")


def enemy_target(name, costumes, layer) -> dict:
    b = Blocks()
    b.script(0, 0, [
        b.op("motion_gotoxy", X=num(180), Y=num(120)),
        b.forever([
            b.op("motion_glideto", SECS=num(2), TO=b.menu("motion_glideto_menu", "TO", "_random_")),
        ]),
    ], comment="Un ennemi qui se promène : il glisse vers un endroit au hasard, encore et encore.\n\n"
               "À essayer : 2 secondes → 1 seconde pour qu'il aille plus vite.")
    b.script(0, 260, [
        b.forever([
            b.if_(b.touching(HERO_NAME), [
                b.score_change(-1),
                b.op("looks_sayforsecs", MESSAGE=text("Attrapé !"), SECS=num(1)),
            ]),
        ]),
    ], comment="S'il touche le héros : le score baisse de 1 et l'ennemi dit « Attrapé ! » pendant 1 seconde.")
    return _target(name, costumes, b, layer=layer, rotation="don't rotate")


def stage_target(backdrop_costume, with_score: bool) -> dict:
    b = Blocks()
    if with_score:
        b.script(0, 0, [b.score_set(0)], comment="Au départ, le score repart à 0.")
    return {"isStage": True, "name": "Stage",
            "variables": {SCORE_ID: [SCORE_NAME, 0]} if with_score else {},
            "lists": {}, "broadcasts": {}, "blocks": b.blocks, "comments": b.comments,
            "currentCostume": 0, "costumes": [backdrop_costume], "sounds": [], "volume": 100,
            "layerOrder": 0, "tempo": 60, "videoTransparency": 50, "videoState": "on",
            "textToSpeechLanguage": None}


def score_monitor() -> dict:
    return {"id": SCORE_ID, "mode": "large", "opcode": "data_variable", "params": {"VARIABLE": SCORE_NAME},
            "spriteName": None, "value": 0, "width": 0, "height": 0, "x": 5, "y": 5, "visible": True,
            "sliderMin": 0, "sliderMax": 100, "isDiscrete": True}


# --------------------------------------------------------------------------- assemblage

def build_project(heros: list[Path], decor: Path | None, objets: list[Path], ennemis: list[Path],
                  step: int = 8) -> tuple[dict, Assets]:
    assets = Assets()
    stage = stage_target(assets.costume("décor", load_backdrop(decor)), with_score=bool(objets or ennemis))
    targets = [stage]
    targets.append(hero_target([assets.costume(f"costume{i}", load_sprite_image(p, HERO_PX))
                                for i, p in enumerate(heros, 1)], step))
    layer = 1
    for i, p in enumerate(objets, 1):
        targets.append(object_target(f"Objet {i}", [assets.costume("objet", load_sprite_image(p, OBJECT_PX))], layer))
        layer += 1
    for i, p in enumerate(ennemis, 1):
        targets.append(enemy_target(f"Ennemi {i}", [assets.costume("ennemi", load_sprite_image(p, ENEMY_PX))], layer))
        layer += 1
    targets[1]["layerOrder"] = layer  # héros au premier plan
    project = {"targets": targets, "monitors": [score_monitor()] if (objets or ennemis) else [],
               "extensions": [], "meta": {"semver": "3.0.0", "vm": "0.2.0", "agent": "dessin2jeu"}}
    return project, assets


def write_sb3(project: dict, assets: Assets, path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("project.json", json.dumps(project, ensure_ascii=False))
        for name, data in assets.files.items():
            z.writestr(name, data)


def write_sprite3(target: dict, assets: Assets, path: Path):
    """Un sprite seul (avec ses scripts) à importer dans n'importe quel projet Scratch."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("sprite.json", json.dumps(target, ensure_ascii=False))
        for c in target["costumes"]:
            z.writestr(c["md5ext"], assets.files[c["md5ext"]])


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Crée un projet Scratch 3 (.sb3) jouable à partir de dessins détourés.")
    ap.add_argument("--heros", type=Path, action="append", required=True,
                    help="image du héros ; à répéter pour plusieurs costumes (animation de marche)")
    ap.add_argument("--decor", type=Path, help="image de fond (sinon ciel et prairie)")
    ap.add_argument("--objet", type=Path, action="append", default=[], help="objet à attraper (+1), répétable")
    ap.add_argument("--ennemi", type=Path, action="append", default=[], help="ennemi qui se promène (-1), répétable")
    ap.add_argument("--pas", type=int, default=8, help="vitesse du héros, en pas par image (défaut : %(default)s)")
    ap.add_argument("-o", "--out", type=Path, default=Path("jeu.sb3"), help="fichier .sb3 à écrire")
    ap.add_argument("--sprite3", type=Path, metavar="DOSSIER",
                    help="écrit aussi chaque sprite en .sprite3 dans ce dossier")
    args = ap.parse_args(argv)

    project, assets = build_project(args.heros, args.decor, args.objet, args.ennemi, args.pas)
    write_sb3(project, assets, args.out)
    print(f"✓ {args.out} : héros ({len(args.heros)} costume(s)), {len(args.objet)} objet(s), "
          f"{len(args.ennemi)} ennemi(s), décor {'perso' if args.decor else 'par défaut'}")
    if args.sprite3:
        for t in project["targets"][1:]:
            p = args.sprite3 / f"{t['name']}.sprite3"
            write_sprite3(t, assets, p)
            print(f"✓ {p}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
