"""Lance l'éditeur de jeu : un petit serveur local qui sert les pages de web/ et range les jeux.

  uv run d2j-editeur                     # ouvre http://127.0.0.1:8765/web/editeur.html
  uv run d2j-editeur --jeu mon-jeu       # ouvre (ou crée) mes-jeux/mon-jeu/
  uv run d2j-editeur --port 9000 --sans-navigateur

Un jeu = un dossier mes-jeux/<nom>/ avec jeu.json (tout le jeu, lisible et modifiable à la main
ou par Claude) et ses fichiers (images/, sons/, modules/). Les pages se rechargent toutes seules
quand jeu.json change sur le disque.

API :
  POST /api/detourer                corps = la photo, en-tête X-Filename → {name, mode, sprites, decor, warnings}
  GET  /api/jeux                    → [{nom, titre, dossier, modifie}]
  POST /api/jeux                    corps = {"titre": "…", "depuis": "exemples/demo"} → {nom}
  PUT  /api/jeux/<nom>              corps = jeu.json (texte JSON) → {ok, modifie}
  POST /api/jeux/<nom>/fichier?chemin=sons/miam.webm   corps = le fichier → {url}
  GET  /api/jeux/<nom>/fichiers?dossier=images          → [url…]
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import unicodedata
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit, parse_qs

from .detourage import Params, process, write_manifest

ROOT = Path(__file__).resolve().parents[2]     # dossier du projet (web/, out/, photos/, mes-jeux/)
OUT = ROOT / "out"                               # changé par --out
PHOTOS = ROOT / "photos"
JEUX = ROOT / "mes-jeux"
EXEMPLES = ROOT / "exemples"
MAX_UPLOAD = 40 * 1024 * 1024
FILE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".webm", ".ogg", ".mp3", ".wav", ".m4a", ".json"}
_lock = threading.Lock()                         # un détourage (ou une écriture) à la fois


def slugify(text: str, fallback: str = "jeu") -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-zA-Z0-9_-]+", "-", ascii_text).strip("-").lower()[:40] or fallback


def game_dir(name: str) -> Path | None:
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,59}", name):
        return None
    return JEUX / name


def list_games() -> list[dict]:
    games = []
    for base, kind in ((JEUX, "mes-jeux"), (EXEMPLES, "exemples")):
        if not base.exists():
            continue
        for f in sorted(base.glob("*/jeu.json")):
            try:
                titre = json.loads(f.read_text()).get("titre") or f.parent.name
            except (OSError, ValueError):
                titre = f.parent.name + " (jeu.json illisible)"
            games.append({"nom": f.parent.name, "titre": titre, "dossier": kind, "modifie": f.stat().st_mtime})
    return games


def create_game(titre: str, depuis: str | None = None, nom: str | None = None) -> str:
    JEUX.mkdir(exist_ok=True)
    src = (ROOT / depuis).resolve() if depuis else None
    if src and not (ROOT in src.parents and (src / "jeu.json").exists()):
        src = None
    titre_source = json.loads((src / "jeu.json").read_text()).get("titre") if src else None
    stem = slugify(nom or titre or titre_source or "mon-jeu", "mon-jeu")
    name, n = stem, 2
    while (JEUX / name).exists():
        name, n = f"{stem}-{n}", n + 1
    dest = JEUX / name
    if src:
        shutil.copytree(src, dest)
        data = json.loads((dest / "jeu.json").read_text())
        # les fichiers de l'exemple ont été copiés : on pointe vers la copie
        text = json.dumps(data, ensure_ascii=False, indent=2).replace(
            "/" + src.relative_to(ROOT).as_posix() + "/", f"/mes-jeux/{name}/")
        data = json.loads(text)
        if titre:
            data["titre"] = titre
    else:
        dest.mkdir(parents=True)
        data = {"version": 2, "titre": titre or "Mon jeu"}
    (dest / "jeu.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    return name


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):  # silencieux, sauf erreurs
        if args and str(args[1]).startswith(("4", "5")):
            super().log_message(fmt, *args)

    def _json(self, code: int, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self) -> bytes | None:
        length = int(self.headers.get("Content-Length") or 0)
        if not 0 < length <= MAX_UPLOAD:
            return None
        return self.rfile.read(length)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/api/jeux":
            return self._json(200, list_games())
        m = re.fullmatch(r"/api/jeux/([^/?]+)/fichiers", url.path)
        if m:  # les fichiers d'un dossier du jeu (images/, sons/…), plus récents d'abord
            folder = game_dir(m.group(1))
            sub = (parse_qs(url.query).get("dossier") or ["images"])[0]
            target = (folder / sub).resolve() if folder else None
            if not target or folder.resolve() not in target.parents or not target.is_dir():
                return self._json(200, [])
            files = sorted((f for f in target.iterdir() if f.suffix.lower() in FILE_TYPES), key=lambda f: -f.stat().st_mtime)
            return self._json(200, ["/" + f.relative_to(ROOT).as_posix() for f in files])
        return super().do_GET()

    def do_PUT(self):
        m = re.fullmatch(r"/api/jeux/([^/?]+)", urlsplit(self.path).path)
        folder = game_dir(m.group(1)) if m else None
        if not folder:
            return self._json(404, {"error": "jeu inconnu"})
        data = self._body()
        if data is None:
            return self._json(413, {"error": "jeu vide ou trop lourd"})
        try:
            json.loads(data)
        except ValueError as e:
            return self._json(400, {"error": f"jeu.json invalide : {e}"})
        with _lock:
            folder.mkdir(parents=True, exist_ok=True)
            path = folder / "jeu.json"
            path.write_bytes(data if data.endswith(b"\n") else data + b"\n")
        return self._json(200, {"ok": True, "modifie": path.stat().st_mtime})

    def do_POST(self):
        url = urlsplit(self.path)
        if url.path == "/api/detourer":
            return self.detourer()
        if url.path == "/api/jeux":
            try:
                req = json.loads(self._body() or b"{}")
            except ValueError:
                return self._json(400, {"error": "demande illisible"})
            with _lock:
                name = create_game(req.get("titre") or ("" if req.get("depuis") else "Mon jeu"), req.get("depuis"), req.get("nom"))
            return self._json(200, {"nom": name})
        m = re.fullmatch(r"/api/jeux/([^/?]+)/fichier", url.path)
        folder = game_dir(m.group(1)) if m else None
        if not folder or not folder.exists():
            return self._json(404, {"error": "jeu inconnu"})
        chemin = (parse_qs(url.query).get("chemin") or [""])[0]
        target = (folder / chemin).resolve()
        if folder.resolve() not in target.parents or target.suffix.lower() not in FILE_TYPES:
            return self._json(400, {"error": "chemin refusé"})
        data = self._body()
        if data is None:
            return self._json(413, {"error": "fichier vide ou trop lourd"})
        with _lock:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        return self._json(200, {"url": "/" + target.relative_to(ROOT).as_posix()})

    def detourer(self):
        data = self._body()
        if data is None:
            return self._json(413, {"error": "photo vide ou trop lourde"})
        raw = unquote(self.headers.get("X-Filename") or "photo.jpg")
        stem = slugify(Path(raw).stem, "photo")
        suffix = Path(raw).suffix.lower() if Path(raw).suffix.lower() in {
            ".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp", ".bmp", ".tif", ".tiff"} else ".jpg"
        with _lock:
            PHOTOS.mkdir(exist_ok=True)
            name, n = stem, 2
            while (PHOTOS / f"{name}{suffix}").exists() or (OUT / name).exists():
                name, n = f"{stem}-{n}", n + 1
            photo = PHOTOS / f"{name}{suffix}"
            photo.write_bytes(data)
            try:
                report = process(photo, OUT, Params())
                write_manifest(OUT)
            except Exception as e:  # photo illisible, etc.
                return self._json(422, {"error": f"détourage impossible : {e}"})
        base = f"/{OUT.relative_to(ROOT).as_posix()}/{name}/"
        return self._json(200, {
            "name": name, "mode": report.mode, "warnings": report.warnings,
            "sprites": [base + s["file"] for s in report.sprites],
            "decor": base + "decor.png" if report.mode == "decor" else None,
        })


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Lance l'éditeur de jeu dessin2jeu dans le navigateur.")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--sans-navigateur", action="store_true", help="ne pas ouvrir le navigateur")
    ap.add_argument("--jeu", metavar="NOM", help="le jeu à ouvrir (dossier de mes-jeux/, créé s'il n'existe pas)")
    ap.add_argument("--out", default="out", metavar="DOSSIER",
                    help="dossier des dessins détourés, dans le projet (défaut : out)")
    args = ap.parse_args(argv)

    global OUT
    OUT = (ROOT / args.out).resolve()
    if ROOT not in OUT.parents:
        ap.error("--out doit être un dossier du projet")
    OUT.mkdir(exist_ok=True)
    write_manifest(OUT)
    JEUX.mkdir(exist_ok=True)
    name = args.jeu and slugify(args.jeu)
    if name and not (JEUX / name / "jeu.json").exists():
        name = create_game(args.jeu, nom=name)
    if not name:  # le dernier jeu modifié, ou un nouveau
        mine = [g for g in list_games() if g["dossier"] == "mes-jeux"]
        name = max(mine, key=lambda g: g["modifie"])["nom"] if mine else create_game("Mon jeu")
    server = ThreadingHTTPServer(("127.0.0.1", args.port), partial(Handler, directory=str(ROOT)))
    url = f"http://127.0.0.1:{args.port}/web/editeur.html?jeu={name}"
    if args.out != "out":
        url += f"&out=/{OUT.relative_to(ROOT).as_posix()}/"
    print(f"Éditeur prêt : {url}\nJeu : mes-jeux/{name}/jeu.json\n(Ctrl+C pour arrêter)")
    if not args.sans_navigateur:
        threading.Timer(0.5, webbrowser.open, (url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nÉditeur arrêté.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
