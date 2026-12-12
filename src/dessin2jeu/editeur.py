"""Lance l'éditeur de jeu : un petit serveur local qui sert web/editeur.html et détoure les photos envoyées.

  uv run d2j-editeur            # ouvre http://127.0.0.1:8765/web/editeur.html
  uv run d2j-editeur --port 9000 --sans-navigateur

API :
  POST /api/detourer   corps = la photo, en-tête X-Filename = nom du fichier (encodé URL)
                       → {"name", "mode", "sprites": [url…], "decor": url|null, "warnings": […]}
"""

from __future__ import annotations

import argparse
import json
import re
import unicodedata
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

from .detourage import Params, process, write_manifest

ROOT = Path(__file__).resolve().parents[2]     # dossier du projet (web/, out/, photos/)
OUT = ROOT / "out"                               # changé par --out
PHOTOS = ROOT / "photos"
MAX_UPLOAD = 40 * 1024 * 1024
_lock = threading.Lock()                         # un détourage à la fois


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):  # silencieux, sauf erreurs
        if args and str(args[1]).startswith(("4", "5")):
            super().log_message(fmt, *args)

    def _json(self, code: int, data: dict):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/api/detourer":
            return self._json(404, {"error": "inconnu"})
        length = int(self.headers.get("Content-Length") or 0)
        if not 0 < length <= MAX_UPLOAD:
            return self._json(413, {"error": "photo vide ou trop lourde"})
        data = self.rfile.read(length)
        raw = unquote(self.headers.get("X-Filename") or "photo.jpg")
        ascii_stem = unicodedata.normalize("NFKD", Path(raw).stem).encode("ascii", "ignore").decode()
        stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", ascii_stem).strip("-").lower()[:40] or "photo"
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
    ap.add_argument("--out", default="out", metavar="DOSSIER",
                    help="dossier des dessins détourés, dans le projet (défaut : out ; ex. mon-jeu pour partir de zéro)")
    args = ap.parse_args(argv)

    global OUT
    OUT = (ROOT / args.out).resolve()
    if ROOT not in OUT.parents:
        ap.error("--out doit être un dossier du projet")
    OUT.mkdir(exist_ok=True)
    write_manifest(OUT)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), partial(Handler, directory=str(ROOT)))
    url = f"http://127.0.0.1:{args.port}/web/editeur.html"
    if args.out != "out":
        url += f"?out=../{OUT.relative_to(ROOT).as_posix()}/"
    print(f"Éditeur prêt : {url}\n(Ctrl+C pour arrêter)")
    if not args.sans_navigateur:
        threading.Timer(0.5, webbrowser.open, (url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nÉditeur arrêté.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
