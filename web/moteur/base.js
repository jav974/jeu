/* dessin2jeu · moteur · base
   Espace de noms, constantes, images, collisions au pixel, pixel art.
   Les fichiers du moteur se chargent dans cet ordre (voir D2J.FICHIERS) et sont
   recopiés tels quels dans le jeu téléchargé : ils ne dépendent de rien d'autre. */
"use strict";
(D2J => {
  const W = 960, H = 540, T = 60; // écran 16 × 9 cases de 60 px
  D2J.W = W; D2J.H = H; D2J.T = T;
  D2J.FICHIERS = ["base.js", "sons.js", "acteurs.js", "jeu.js", "monde.js", "effets.js", "combat.js", "ecrans.js"];
  const rand = D2J.rand = (a, b) => a + Math.random() * (b - a);
  D2J.pick = arr => arr[Math.floor(Math.random() * arr.length)];
  D2J.clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  /* ------------------------------------------------------------- images et collisions */
  const imgCache = new Map();
  D2J.loadImg = src => {
    if (!imgCache.has(src)) imgCache.set(src, new Promise((ok, ko) => {
      const im = new Image(); im.onload = () => ok(im); im.onerror = () => ko(new Error("image introuvable : " + String(src).slice(0, 80))); im.src = src;
    }));
    return imgCache.get(src);
  };
  const maskCache = new WeakMap();
  function mask(img) { // silhouette 64 px pour des collisions au pixel près
    if (maskCache.has(img)) return maskCache.get(img);
    let m = null;
    try {
      const s = 64 / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
      const w = Math.max(1, Math.round((img.naturalWidth || img.width) * s)), h = Math.max(1, Math.round((img.naturalHeight || img.height) * s));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3] > 60 ? 1 : 0;
      m = { w, h, a };
    } catch { m = null; } // image « protégée » (ouverte en file://) : on prendra une ellipse
    maskCache.set(img, m);
    return m;
  }
  function solidAt(actor, px, py) {
    const b = actor.box();
    let u = (px - b.x) / b.w; const v = (py - b.y) / b.h;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
    if (actor.mirrored) u = 1 - u;
    const img = actor.pix() || actor.img;
    if (!img) { const dx = u - .5, dy = v - .5; return dx * dx + dy * dy < .2; } // projectile sans image : un disque
    const m = mask(img);
    if (!m) { const dx = u - .5, dy = v - .5; return dx * dx + dy * dy < .16; }
    return m.a[Math.floor(v * m.h) * m.w + Math.floor(u * m.w)] === 1;
  }
  D2J.touching = (a, b) => {
    const A = a.box(), B = b.box();
    const x0 = Math.max(A.x, B.x), y0 = Math.max(A.y, B.y), x1 = Math.min(A.x + A.w, B.x + B.w), y1 = Math.min(A.y + A.h, B.y + B.h);
    if (x1 <= x0 || y1 <= y0) return false;
    const step = Math.max(2, Math.min(x1 - x0, y1 - y0) / 10);
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) if (solidAt(a, x, y) && solidAt(b, x, y)) return true;
    return false;
  };
  D2J.boxHits = (r, a) => { // un rectangle (coup d'épée) touche-t-il le dessin de a ?
    const B = a.box();
    const x0 = Math.max(r.x, B.x), y0 = Math.max(r.y, B.y), x1 = Math.min(r.x + r.w, B.x + B.w), y1 = Math.min(r.y + r.h, B.y + B.h);
    if (x1 <= x0 || y1 <= y0) return false;
    const step = Math.max(2, Math.min(x1 - x0, y1 - y0) / 8);
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) if (solidAt(a, x, y)) return true;
    return false;
  };

  /* ------------------------------------------------------------- pixel art
     Chaque dessin est réduit en une petite grille : pour chaque gros pixel, on regarde
     5×5 points du dessin, chacun « vote » pour la couleur de la palette la plus proche,
     et les traits foncés votent plus fort (sinon les contours fins disparaîtraient).
     Ensuite : transparence nette, contour d'un pixel, et agrandissement sans lissage. */
  D2J.PIX = null; // style pixel art en cours (null = dessin) : les collisions suivent alors l'image en pixels, celle qu'on voit
  const hexRGB = D2J.hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const PALETTES = D2J.PALETTES = {
    console: ["#000000", "#1d2b53", "#7e2553", "#008751", "#ab5236", "#5f574f", "#c2c3c7", "#fff1e8",
              "#ff004d", "#ffa300", "#ffec27", "#00e436", "#29adff", "#83769c", "#ff77a8", "#ffccaa"].map(hexRGB),
    gameboy: ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"].map(hexRGB),
  };
  const MONO_STEPS = [80, 150, 215]; // seuils de gris des 4 verts
  const lum = (r, g, b) => .299 * r + .587 * g + .114 * b;
  function seeded(seed) { let s = (seed >>> 0) || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
  function kmeans(d, k) { // les k couleurs principales d'un dessin (k-means++)
    const pts = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) pts.push([d[i], d[i + 1], d[i + 2]]);
    if (!pts.length) return [[0, 0, 0]];
    const rnd = seeded(pts.length), dist = (p, c) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
    const C = [pts[Math.floor(rnd() * pts.length)].slice()], d2 = new Float64Array(pts.length).fill(Infinity);
    while (C.length < k) {
      const c = C[C.length - 1]; let sum = 0;
      for (let i = 0; i < pts.length; i++) { d2[i] = Math.min(d2[i], dist(pts[i], c)); sum += d2[i]; }
      if (!sum) break;
      let r = rnd() * sum, i = 0;
      for (; i < pts.length - 1; i++) { r -= d2[i]; if (r <= 0) break; }
      C.push(pts[i].slice());
    }
    for (let it = 0; it < 10; it++) {
      const acc = C.map(() => [0, 0, 0, 0]);
      for (const p of pts) {
        let b = 0, bd = Infinity;
        for (let j = 0; j < C.length; j++) { const dd = dist(p, C[j]); if (dd < bd) { bd = dd; b = j; } }
        acc[b][0] += p[0]; acc[b][1] += p[1]; acc[b][2] += p[2]; acc[b][3]++;
      }
      acc.forEach((a, j) => { if (a[3]) C[j] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
    }
    return C.map(c => c.map(Math.round));
  }
  function matcher(pal, mono) { // couleur → numéro de la couleur la plus proche dans la palette
    const cache = new Map(), n = pal.length;
    return (r, g, b) => {
      const key = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);
      let j = cache.get(key);
      if (j !== undefined) return j;
      if (mono) { const l = lum(r, g, b); j = MONO_STEPS.findIndex(t => l < t); if (j < 0) j = n - 1; }
      else {
        let bd = Infinity;
        pal.forEach((c, i) => {
          const rm = (r + c[0]) / 2, dr = r - c[0], dg = g - c[1], db = b - c[2];
          const dd = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
          if (dd < bd) { bd = dd; j = i; }
        });
      }
      cache.set(key, j); return j;
    };
  }
  const palCache = new WeakMap(), pixCache = new WeakMap();
  function paletteOf(img, S, k) {
    if (S.palette !== "dessin") return PALETTES[S.palette] || PALETTES.console;
    if (!palCache.has(img)) {
      const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height, s = 96 / Math.max(nw, nh);
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(nw * s)); c.height = Math.max(1, Math.round(nh * s));
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height);
      palCache.set(img, kmeans(g.getImageData(0, 0, c.width, c.height).data, k));
    }
    return palCache.get(img);
  }
  // rows = hauteur en gros pixels ; cols = 0 → selon les proportions ; opaque = décor (recadré, sans contour)
  D2J.pixelize = (img, cols, rows, S, opaque = false) => {
    let m = pixCache.get(img); if (!m) pixCache.set(img, m = new Map());
    const key = [cols, rows, S.palette, S.contour && !opaque].join("|");
    if (!m.has(key)) {
      let out;
      try { out = doPixelize(img, cols, rows, S, opaque); } catch { out = img; } // image « protégée » : on la garde telle quelle
      m.set(key, out);
    }
    return m.get(key);
  };
  function doPixelize(img, cols, rows, S, opaque) {
    const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height, K = 5; // une image, ou une toile (studio)
    if (!cols) cols = Math.max(1, Math.round(rows * nw / nh));
    let sx = 0, sy = 0, sw = nw, sh = nh;
    if (opaque) { const s = Math.max(cols / nw, rows / nh); sw = cols / s; sh = rows / s; sx = (nw - sw) / 2; sy = (nh - sh) / 2; }
    const src = document.createElement("canvas"); src.width = cols * K; src.height = rows * K;
    const sg = src.getContext("2d", { willReadFrequently: true }); sg.imageSmoothingQuality = "high";
    sg.drawImage(img, sx, sy, sw, sh, 0, 0, cols * K, rows * K);
    const d = sg.getImageData(0, 0, cols * K, rows * K).data;
    const pal = paletteOf(img, S, opaque ? 16 : 8), near = matcher(pal, S.palette === "gameboy");
    const pad = S.contour && !opaque ? 1 : 0, ow = cols + 2 * pad, oh = rows + 2 * pad;
    const idx = new Int16Array(ow * oh).fill(-1), votes = new Float32Array(pal.length);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      votes.fill(0); let n = 0;
      for (let v = 0; v < K; v++) for (let u = 0; u < K; u++) {
        const i = ((y * K + v) * cols * K + x * K + u) * 4;
        if (d[i + 3] < 110) continue;
        n++; votes[near(d[i], d[i + 1], d[i + 2])] += 1 + 4 * Math.max(0, (150 - lum(d[i], d[i + 1], d[i + 2])) / 150);
      }
      if (!n || (!opaque && n < K * K * .4)) continue;
      let b = 0; for (let j = 1; j < votes.length; j++) if (votes[j] > votes[b]) b = j;
      idx[(y + pad) * ow + x + pad] = b;
    }
    let outline = [24, 18, 30];
    if (pad) {
      if (S.palette !== "dessin") outline = pal.reduce((a, c) => lum(...c) < lum(...a) ? c : a);
      for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
        const i = y * ow + x; if (idx[i] !== -1) continue;
        if ((x > 0 && idx[i - 1] >= 0) || (x < ow - 1 && idx[i + 1] >= 0) || (y > 0 && idx[i - ow] >= 0) || (y < oh - 1 && idx[i + ow] >= 0)) idx[i] = -2;
      }
    }
    const out = document.createElement("canvas"); out.width = ow; out.height = oh;
    const og = out.getContext("2d"), id = og.createImageData(ow, oh);
    for (let i = 0; i < ow * oh; i++) {
      if (idx[i] === -1) continue;
      const c = idx[i] === -2 ? outline : pal[idx[i]];
      id.data.set([c[0], c[1], c[2], 255], i * 4);
    }
    og.putImageData(id, 0, 0);
    out.naturalWidth = ow; out.naturalHeight = oh; out.pad = pad;
    return out;
  }
  D2J.BG = { // ciel et prairie par défaut ; la version « console » a des couleurs que la palette 16 couleurs sait tramer
    dessin: { sky: ["#bfe1ff", "#eef7ff"], hills: "#cfe9b4", grass: ["#d9efc0", "#b2db8a"] },
    console: { sky: ["#29adff", "#5ab8ff"], hills: "#6ad86a", grass: ["#7fe07f", "#1fa34f"] },
  };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  D2J.quantizeCanvas = (c, S, dither = true) => { // ramène une image à la palette fixe, avec un tramage façon console
    if (S.palette === "dessin") return;
    const pal = PALETTES[S.palette] || PALETTES.console, near = matcher(pal, S.palette === "gameboy");
    const g = c.getContext("2d"), id = g.getImageData(0, 0, c.width, c.height), d = id.data, w = c.width;
    const spread = !dither ? 0 : S.palette === "gameboy" ? 70 : 56, cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
    for (let i = 0, k = 0; i < d.length; i += 4, k++) {
      if (d[i + 3] === 0) continue;
      const t = (BAYER[(Math.floor(k / w) % 4) * 4 + (k % w) % 4] / 16 - .47) * spread;
      const p = pal[near(cl(d[i] + t), cl(d[i + 1] + t), cl(d[i + 2] + t))];
      d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = d[i + 3] < 128 ? 0 : 255;
    }
    g.putImageData(id, 0, 0);
  };
  const colorCache = new Map();
  D2J.paletteColor = (css, S) => { // une couleur ramenée dans la palette du pixel art
    if (!S || S.palette === "dessin" || !css || !css.startsWith("#") || css.length !== 7) return css;
    const k = S.palette + css;
    if (!colorCache.has(k)) { const pal = PALETTES[S.palette], p = pal[matcher(pal, S.palette === "gameboy")(...hexRGB(css))]; colorCache.set(k, `rgb(${p})`); }
    return colorCache.get(k);
  };
  D2J.lum = lum;

  /* ------------------------------------------------------------- extensions
     Un module maison (jeu.json → "modules") peut ajouter des effets, des conditions
     et des crochets sans toucher au moteur : voir docs/MODULES.md. */
  D2J.EFFETS_MAISON = {}; D2J.CONDITIONS_MAISON = {}; D2J.MODULES = [];
  // D2J._source = le fichier du module en cours de chargement (pour pouvoir le recharger à chaud)
  D2J.effet = (nom, label, fn) => { D2J.EFFETS_MAISON[nom] = { label, fn, source: D2J._source }; };
  D2J.condition = (nom, label, fn) => { D2J.CONDITIONS_MAISON[nom] = { label, fn, source: D2J._source }; };
  D2J.module = m => { m.source = D2J._source; D2J.MODULES.push(m); };
  D2J.oublierModule = src => { // retire tout ce qu'un module avait ajouté
    for (const t of [D2J.EFFETS_MAISON, D2J.CONDITIONS_MAISON]) for (const k of Object.keys(t)) if (t[k].source === src) delete t[k];
    for (let i = D2J.MODULES.length - 1; i >= 0; i--) if (D2J.MODULES[i].source === src) D2J.MODULES.splice(i, 1);
  };
})(window.D2J = window.D2J || {});
