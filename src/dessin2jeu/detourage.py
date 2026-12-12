"""Détourage de dessins sur papier : photo ou scan -> sprites PNG transparents.

Étapes :
  1. Trouver la feuille (zone claire et peu saturée) et la redresser si c'est un quadrilatère.
  2. Estimer l'éclairage du papier (ombres, papier gris) et le neutraliser : le papier devient blanc.
  3. Repérer l'encre (tout ce qui est nettement plus foncé ou plus coloré que le papier).
  4. Regrouper les traits proches en objets, boucher l'intérieur et faire un sprite par objet.
  5. Si le dessin couvre presque toute la feuille, c'est une scène : on sort un décor.

Usage :
  uv run d2j-detourer samples/raw/*.jpg -o out/
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass, field, asdict
from pathlib import Path

import cv2
import numpy as np


@dataclass
class Params:
    max_side: int = 2000          # taille de travail (px, plus grand côté)
    ink_threshold: int = 38       # écart minimal au papier pour compter comme de l'encre (0-255)
    gap: float = 0.015            # distance de regroupement des traits (fraction du petit côté)
    min_sprite: float = 0.004     # surface minimale d'un sprite (fraction de la feuille)
    scene_coverage: float = 0.55  # au-delà, on considère que c'est une scène pleine page
    sprite_max_side: int = 800    # taille max des sprites exportés
    sticker: int = 0              # épaisseur d'un contour blanc façon autocollant (px, 0 = aucun)
    margin: int = 6               # marge transparente autour des sprites (px)


@dataclass
class Report:
    source: str
    paper_found: bool = False
    paper_fraction: float = 0.0
    perspective_corrected: bool = False
    mode: str = "sprites"         # "sprites" ou "decor"
    ink_coverage: float = 0.0
    sprites: list = field(default_factory=list)
    warnings: list = field(default_factory=list)


# --------------------------------------------------------------------------- chargement

def load_image(path: Path, max_side: int) -> np.ndarray:
    img = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if img is None and path.suffix.lower() in {".heic", ".heif"}:
        # photos d'iPhone : OpenCV ne lit pas le HEIC, macOS le convertit avec sips
        import subprocess, tempfile
        with tempfile.TemporaryDirectory() as tmp:
            jpg = Path(tmp) / "photo.jpg"
            subprocess.run(["sips", "-s", "format", "jpeg", str(path), "--out", str(jpg)],
                           check=False, capture_output=True)
            img = cv2.imread(str(jpg), cv2.IMREAD_UNCHANGED)
    if img is None:
        raise ValueError(f"image illisible : {path}")
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    elif img.shape[2] == 4:  # PNG avec transparence : on pose sur du blanc
        alpha = img[..., 3:4].astype(np.float32) / 255
        img = (img[..., :3] * alpha + 255 * (1 - alpha)).astype(np.uint8)
    h, w = img.shape[:2]
    scale = max_side / max(h, w)
    if scale < 1:
        img = cv2.resize(img, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_AREA)
    return img


# --------------------------------------------------------------------------- 1. feuille

def _order_quad(pts: np.ndarray) -> np.ndarray:
    pts = pts.reshape(4, 2).astype(np.float32)
    s, d = pts.sum(1), np.diff(pts, axis=1).ravel()
    return np.array([pts[s.argmin()], pts[d.argmin()], pts[s.argmax()], pts[d.argmax()]])


def _fill_holes(mask: np.ndarray, close_on_border: bool = False) -> np.ndarray:
    """Remplit l'intérieur des formes fermées (mask uint8 0/255).

    close_on_border : sur chaque bord de l'image, le segment compris entre le premier et le
    dernier pixel du masque compte comme fermé (une feuille coupée par le cadre de la photo).
    """
    h, w = mask.shape
    padded = cv2.copyMakeBorder(mask, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)
    if close_on_border:
        for edge, sl in ((mask[0], np.s_[0, :]), (mask[-1], np.s_[-1, :]),
                         (mask[:, 0], np.s_[:, 0]), (mask[:, -1], np.s_[:, -1])):
            idx = np.flatnonzero(edge)
            # on ne ferme que si la feuille occupe l'essentiel de ce segment de bord
            # (sinon ce sont des bouts de table claire qui touchent le cadre)
            if len(idx) and len(idx) >= 0.6 * (idx[-1] - idx[0] + 1) and len(idx) >= 0.15 * len(edge):
                line = padded[sl]
                line[idx[0] + 1: idx[-1] + 2] = 255
    flood = padded.copy()
    cv2.floodFill(flood, np.zeros((h + 4, w + 4), np.uint8), (0, 0), 255)
    holes = cv2.bitwise_not(flood)[1:-1, 1:-1]
    return cv2.bitwise_or(mask, holes)


def find_paper(img: np.ndarray, report: Report):
    """Renvoie (image recadrée/redressée, masque de la feuille)."""
    h, w = img.shape[:2]
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    # « papier-itude » : clair et peu saturé
    score = np.clip(hsv[..., 2].astype(np.int16) - hsv[..., 1].astype(np.int16), 0, 255).astype(np.uint8)
    score = cv2.GaussianBlur(score, (0, 0), max(2, min(h, w) / 300))
    _, cand = cv2.threshold(score, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    k = max(5, int(min(h, w) * 0.04)) | 1
    ell = lambda s: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (s, s))
    cand = cv2.morphologyEx(cand, cv2.MORPH_CLOSE, ell(k))
    # ouverture large : coupe les « doigts » de table claire accrochés à la feuille
    cand = cv2.morphologyEx(cand, cv2.MORPH_OPEN, ell(int(min(h, w) * 0.07) | 1))

    n, labels, stats, _ = cv2.connectedComponentsWithStats(cand)
    if n <= 1:
        report.warnings.append("feuille non trouvée : image entière utilisée")
        return img, np.full((h, w), 255, np.uint8)
    best = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    paper = np.where(labels == best, 255, 0).astype(np.uint8)
    # Les aplats colorés du dessin ne ressemblent pas à du papier : on les récupère en
    # bouchant l'intérieur de la feuille, le bord de la photo fermant la feuille là où elle le touche.
    paper = _fill_holes(paper, close_on_border=True)
    frac = float(paper.mean() / 255)
    report.paper_fraction = round(frac, 3)

    if frac < 0.12:
        report.warnings.append(f"feuille trop petite ({frac:.0%}) : image entière utilisée")
        return img, np.full((h, w), 255, np.uint8)
    report.paper_found = True
    if frac > 0.9:  # scan ou photo cadrée sur la feuille
        return img, np.full((h, w), 255, np.uint8)

    # Quadrilatère ? -> correction de perspective
    contours, _ = cv2.findContours(paper, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cnt = max(contours, key=cv2.contourArea)
    hull = cv2.convexHull(cnt)
    quad = cv2.approxPolyDP(hull, 0.02 * cv2.arcLength(hull, True), True)
    touches_all_borders = frac > 0.97
    if len(quad) == 4 and not touches_all_borders:
        solidity = cv2.contourArea(cnt) / max(cv2.contourArea(quad), 1)
        if solidity > 0.9:
            q = _order_quad(quad)
            wa = np.linalg.norm(q[1] - q[0]); wb = np.linalg.norm(q[2] - q[3])
            ha = np.linalg.norm(q[3] - q[0]); hb = np.linalg.norm(q[2] - q[1])
            W, H = int(max(wa, wb)), int(max(ha, hb))
            dst = np.array([[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]], np.float32)
            M = cv2.getPerspectiveTransform(q, dst)
            warped = cv2.warpPerspective(img, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            report.perspective_corrected = True
            report.paper_quad = q.round().astype(int).tolist()  # type: ignore[attr-defined]
            return warped, np.full((H, W), 255, np.uint8)

    # Forme irrégulière (papier découpé, scan…) : on recadre sur la feuille
    x, y, bw, bh = cv2.boundingRect(cnt)
    report.paper_contour = cnt  # type: ignore[attr-defined]
    return img[y:y + bh, x:x + bw].copy(), paper[y:y + bh, x:x + bw].copy()


# --------------------------------------------------------------------------- 2. éclairage

def estimate_paper_light(img: np.ndarray, paper: np.ndarray) -> np.ndarray:
    """Couleur du papier en chaque point (ombres, dégradés), sans les zones dessinées.

    On découpe l'image en cases, on prend la teinte claire de chaque case, on écarte les cases
    qui ne ressemblent pas à du papier (trop sombres ou trop colorées, ex. un grand aplat),
    puis on comble ces trous à partir des cases voisines.
    """
    h, w = img.shape[:2]
    cells = 28
    cs = max(h, w) / cells
    gh, gw = max(2, round(h / cs)), max(2, round(w / cs))
    grid = np.zeros((gh, gw, 3), np.float32)
    valid = np.zeros((gh, gw), np.float32)
    ys = np.linspace(0, h, gh + 1).astype(int)
    xs = np.linspace(0, w, gw + 1).astype(int)

    paper_px = img[paper > 0].reshape(-1, 3).astype(np.float32)
    ref = np.percentile(paper_px, 90, axis=0) if len(paper_px) else np.array([255, 255, 255], np.float32)
    ref_l = ref.mean()

    for i in range(gh):
        for j in range(gw):
            m = paper[ys[i]:ys[i + 1], xs[j]:xs[j + 1]] > 0
            if m.mean() < 0.5:
                continue
            px = img[ys[i]:ys[i + 1], xs[j]:xs[j + 1]][m].reshape(-1, 3).astype(np.float32)
            c = np.percentile(px, 92, axis=0)
            sat = c.max() - c.min()
            if c.mean() > 0.72 * ref_l and sat < 45 + (ref.max() - ref.min()):
                grid[i, j] = c
                valid[i, j] = 1

    if valid.sum() == 0:
        return np.broadcast_to(ref, img.shape).astype(np.float32).copy()

    # Comblement : convolution normalisée de plus en plus large
    filled = grid.copy()
    known = valid.copy()
    sigma = 1.0
    while (known == 0).any() and sigma < 64:
        num = cv2.GaussianBlur(grid * valid[..., None], (0, 0), sigma)
        den = cv2.GaussianBlur(valid, (0, 0), sigma)[..., None]
        est = np.divide(num, den, out=np.zeros_like(num), where=den > 1e-4)
        newly = (known == 0) & (den[..., 0] > 1e-4)
        filled[newly] = est[newly]
        known[newly] = 1
        sigma *= 2
    filled[known == 0] = ref
    filled = cv2.GaussianBlur(filled, (0, 0), 0.8)
    return cv2.resize(filled, (w, h), interpolation=cv2.INTER_CUBIC)


def whiten(img: np.ndarray, light: np.ndarray) -> np.ndarray:
    norm = img.astype(np.float32) / np.maximum(light, 1) * 255
    return np.clip(norm, 0, 255).astype(np.uint8)


# --------------------------------------------------------------------------- 3-4. encre et objets

def ink_mask(norm: np.ndarray, paper: np.ndarray, p: Params) -> np.ndarray:
    darkness = 255 - norm.min(axis=2)  # un canal qui « tombe » = encre (marche aussi pour le jaune)
    darkness = cv2.medianBlur(darkness, 3)
    ink = np.where(darkness > p.ink_threshold, 255, 0).astype(np.uint8)
    # on ignore le bord de la feuille (ombres, découpe)
    m = max(3, int(min(paper.shape) * 0.012))
    inner = cv2.erode(paper, cv2.getStructuringElement(cv2.MORPH_RECT, (m, m)))
    ink = cv2.bitwise_and(ink, inner)
    # poussières
    n, labels, stats, _ = cv2.connectedComponentsWithStats(ink)
    min_speck = max(12, int(ink.size * 2e-5))
    keep = np.zeros(n, bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= min_speck
    return np.where(keep[labels], 255, 0).astype(np.uint8)


def split_objects(ink: np.ndarray, paper: np.ndarray, p: Params) -> list[np.ndarray]:
    """Un masque plein (silhouette) par objet dessiné."""
    short = min(ink.shape)
    g = max(3, int(short * p.gap)) | 1
    grouped = cv2.dilate(ink, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (g, g)))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(grouped)
    paper_area = max(1, int((paper > 0).sum()))
    c = max(3, g // 2) | 1
    close_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (c, c))
    # bande le long du bord de la feuille (et du cadre de l'image)
    bw = max(5, int(short * 0.05)) | 1
    inner = cv2.erode(paper, cv2.getStructuringElement(cv2.MORPH_RECT, (bw, bw)),
                      borderType=cv2.BORDER_CONSTANT, borderValue=0)
    band = (paper > 0) & (inner == 0)
    objects = []
    for i in range(1, n):
        group = cv2.bitwise_and(ink, np.where(labels == i, 255, 0).astype(np.uint8))
        solid = cv2.morphologyEx(group, cv2.MORPH_CLOSE, close_k)
        solid = _fill_holes(solid)
        on = solid > 0
        area = on.sum()
        if area / paper_area < p.min_sprite:
            continue
        # petit fragment logé dans la bordure = bout de table, de mur ou de scotch
        if area / paper_area < 0.03 and (on & band).sum() > 0.6 * area:
            continue
        objects.append(solid)
    objects.sort(key=lambda m: -(m > 0).sum())
    return objects


def make_sprite(norm: np.ndarray, solid: np.ndarray, p: Params) -> tuple[np.ndarray, tuple[int, int, int, int]]:
    alpha = solid.copy()
    color = norm.copy()
    if p.sticker > 0:
        s = p.sticker * 2 + 1
        border = cv2.dilate(alpha, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (s, s)))
        color[(border > 0) & (alpha == 0)] = 255
        alpha = border
    alpha = cv2.GaussianBlur(alpha, (0, 0), 0.8)  # bord légèrement adouci
    x, y, w, h = cv2.boundingRect((alpha > 8).astype(np.uint8))
    mg = p.margin
    x0, y0 = max(0, x - mg), max(0, y - mg)
    x1, y1 = min(norm.shape[1], x + w + mg), min(norm.shape[0], y + h + mg)
    rgba = np.dstack([color[y0:y1, x0:x1], alpha[y0:y1, x0:x1]])
    scale = p.sprite_max_side / max(rgba.shape[:2])
    if scale < 1:
        rgba = cv2.resize(rgba, (round(rgba.shape[1] * scale), round(rgba.shape[0] * scale)),
                          interpolation=cv2.INTER_AREA)
    return rgba, (x, y, w, h)


# --------------------------------------------------------------------------- pipeline

def process(path: Path, out_root: Path, p: Params, debug: bool = True) -> Report:
    report = Report(source=str(path))
    original = load_image(path, p.max_side)
    page, paper = find_paper(original, report)
    light = estimate_paper_light(page, paper)
    norm = whiten(page, light)
    norm[paper == 0] = 255
    ink = ink_mask(norm, paper, p)
    objects = split_objects(ink, paper, p)

    paper_area = max(1, int((paper > 0).sum()))
    union = np.zeros_like(ink)
    for o in objects:
        union |= o
    coverage = float((union > 0).sum() / paper_area)
    report.ink_coverage = round(coverage, 3)

    out = out_root / path.stem
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.png"):
        old.unlink()

    # Un seul objet qui s'étend sur presque toute la feuille : grand personnage, ou scène
    # reliée par un sol ou un ciel. On exporte le sprite, mais on prévient.
    ph, pw = paper.shape
    if objects:
        _, _, bw, bh = cv2.boundingRect(objects[0])
        if bw > 0.9 * pw and bh > 0.6 * ph:
            report.warnings.append("un élément traverse toute la feuille : si plusieurs personnages sont reliés "
                                   "(sol, ciel…), il faudra le détourage IA pour les séparer")

    if coverage > p.scene_coverage or not objects:
        report.mode = "decor"
        if not objects:
            report.warnings.append("aucun dessin détecté")
        else:
            report.warnings.append(f"le dessin couvre {coverage:.0%} de la feuille : exporté comme décor")
        decor = page if not report.paper_found else norm
        cv2.imwrite(str(out / "decor.png"), decor)
    else:
        for k, solid in enumerate(objects, 1):
            rgba, (x, y, w, h) = make_sprite(norm, solid, p)
            name = f"sprite_{k:02d}.png"
            cv2.imwrite(str(out / name), rgba)
            report.sprites.append({"file": name, "bbox": [x, y, w, h],
                                   "size": [int(rgba.shape[1]), int(rgba.shape[0])]})

    if debug:
        write_debug(out / "debug.jpg", original, page, norm, ink, objects, report)

    data = {k: v for k, v in asdict(report).items()}
    (out / "report.json").write_text(json.dumps(data, ensure_ascii=False, indent=2))
    return report


def write_debug(path: Path, original, page, norm, ink, objects, report: Report):
    """Planche de contrôle : original + feuille | papier blanchi | encre | sprites sur damier."""
    th = 420
    def fit(im):
        if im.ndim == 2:
            im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGR)
        s = th / im.shape[0]
        return cv2.resize(im, (max(1, round(im.shape[1] * s)), th), interpolation=cv2.INTER_AREA)

    a = original.copy()
    lw = max(2, min(a.shape[:2]) // 250)
    quad = getattr(report, "paper_quad", None)
    cnt = getattr(report, "paper_contour", None)
    if quad is not None:
        cv2.polylines(a, [np.array(quad, np.int32)], True, (0, 220, 0), lw * 2)
    elif cnt is not None:
        cv2.drawContours(a, [cnt], -1, (0, 220, 0), lw * 2)

    b = norm.copy()
    for k, o in enumerate(objects, 1):
        x, y, w, h = cv2.boundingRect(o)
        cv2.rectangle(b, (x, y), (x + w, y + h), (255, 0, 200), lw)
        cv2.putText(b, str(k), (x + 4, y + 8 + 14 * lw), cv2.FONT_HERSHEY_SIMPLEX, 0.6 * lw, (255, 0, 200), lw)

    # aperçu des sprites sur damier
    preview = np.full_like(norm, 200)
    tile = max(8, min(norm.shape[:2]) // 40)
    yy, xx = np.indices(norm.shape[:2])
    preview[((yy // tile + xx // tile) % 2) == 0] = 235
    for o in objects:
        preview[o > 0] = norm[o > 0]

    row = np.hstack([fit(a), fit(b), fit(255 - ink), fit(preview)])
    label = f"{Path(report.source).name} | mode={report.mode} | sprites={len(report.sprites)} | couverture={report.ink_coverage:.0%}"
    bar = np.full((34, row.shape[1], 3), 255, np.uint8)
    cv2.putText(bar, label, (8, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 0, 0), 1, cv2.LINE_AA)
    cv2.imwrite(str(path), np.vstack([bar, row]), [cv2.IMWRITE_JPEG_QUALITY, 85])


def write_manifest(out_root: Path) -> Path:
    """Liste tous les dessins détourés de out_root pour la page web/index.html.

    Écrit en JS (et pas en JSON) pour que la page marche en ouvrant le fichier
    directement, sans serveur (fetch() est bloqué en file://).
    """
    entries = []
    for d in sorted(p for p in out_root.iterdir() if p.is_dir()):
        sprites = sorted(f.name for f in d.glob("sprite_*.png"))
        decor = (d / "decor.png").exists()
        if not sprites and not decor:
            continue
        entries.append({"name": d.name, "dir": d.name, "sprites": sprites,
                        "decor": "decor.png" if decor else None})
    path = out_root / "manifest.js"
    path.write_text("window.D2J_MANIFEST = " + json.dumps(entries, ensure_ascii=False, indent=1) + ";\n")
    return path


# --------------------------------------------------------------------------- CLI

def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Détoure des dessins photographiés ou scannés en sprites PNG.")
    ap.add_argument("images", nargs="+", type=Path, help="photos ou scans de dessins")
    ap.add_argument("-o", "--out", type=Path, default=Path("out"), help="dossier de sortie (défaut : out/)")
    ap.add_argument("--seuil", type=int, default=Params.ink_threshold,
                    help="sensibilité à l'encre, plus bas = traits plus pâles captés (défaut : %(default)s)")
    ap.add_argument("--regroupement", type=float, default=Params.gap,
                    help="distance de regroupement des traits, en fraction du petit côté (défaut : %(default)s)")
    ap.add_argument("--taille-min", type=float, default=Params.min_sprite,
                    help="surface minimale d'un sprite, en fraction de la feuille (défaut : %(default)s)")
    ap.add_argument("--autocollant", type=int, default=0, metavar="PX",
                    help="ajoute un contour blanc de PX pixels autour des sprites")
    ap.add_argument("--taille-sprite", type=int, default=Params.sprite_max_side,
                    help="plus grand côté des sprites exportés (défaut : %(default)s)")
    ap.add_argument("--sans-debug", action="store_true", help="ne pas écrire la planche debug.jpg")
    args = ap.parse_args(argv)

    p = Params(ink_threshold=args.seuil, gap=args.regroupement, min_sprite=args.taille_min,
               sticker=args.autocollant, sprite_max_side=args.taille_sprite)
    status = 0
    for path in args.images:
        try:
            r = process(path, args.out, p, debug=not args.sans_debug)
        except Exception as e:  # une image ratée ne bloque pas les autres
            print(f"✗ {path.name}: {e}", file=sys.stderr)
            status = 1
            continue
        what = "décor" if r.mode == "decor" else f"{len(r.sprites)} sprite(s)"
        extra = f"  ⚠ {' ; '.join(r.warnings)}" if r.warnings else ""
        print(f"✓ {path.name}: {what} | feuille {r.paper_fraction:.0%}"
              f"{' redressée' if r.perspective_corrected else ''} | encre {r.ink_coverage:.0%}{extra}")
    if args.out.exists():
        print(f"→ {write_manifest(args.out)} (pour web/index.html)")
    return status


if __name__ == "__main__":
    raise SystemExit(main())
