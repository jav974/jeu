/* dessin2jeu · moteur · acteurs
   Un acteur = un dessin qui vit dans le jeu (héros, objet, ennemi, boss).
   Animations : « marche » (les images du rôle), et en option « attaque », « saut », « touche ». */
"use strict";
(D2J => {
  const { W, H } = D2J;
  let ids = 1;
  const flashCache = new WeakMap();
  function silhouette(img) { // le dessin tout blanc, pour le flash quand on le frappe
    if (flashCache.has(img)) return flashCache.get(img);
    let c = null;
    try {
      c = document.createElement("canvas"); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    } catch { c = null; }
    flashCache.set(img, c); return c;
  }

  class Actor {
    constructor(role, imgs, height, opts = {}) {
      Object.assign(this, {
        id: ids++, role, imgs, h: height, baseH: height, frame: 0, frameClock: 0, x: W / 2, y: H * .8, vx: 0, vy: 0,
        facing: 1, dirX: 1, dirY: 0, t: Math.random() * 10, moving: false, walk: 0, inv: 0, alive: true, target: null,
        onGround: false, platform: null, dir: Math.random() < .5 ? -1 : 1, anims: null, attackT: 0, attackDur: .25,
        hitT: 0, kbx: 0, kby: 0, pv: 1, pvMax: 1, comportement: null, vitesse: 1, tir: 0, tirT: 0, saut: 0, nom: "",
      }, opts);
    }
    get img() {
      const A = this.anims;
      if (A) {
        if (this.attackT > 0 && A.attaque && A.attaque.length) {
          const k = Math.floor((1 - this.attackT / this.attackDur) * A.attaque.length);
          return A.attaque[D2J.clamp(k, 0, A.attaque.length - 1)];
        }
        if (this.inv > .6 && A.touche && A.touche.length) return A.touche[0];
        if (this.onGround === false && this.inAir && A.saut && A.saut.length) return A.saut[this.vy < 0 || A.saut.length < 2 ? 0 : 1];
      }
      return this.imgs[this.frame % this.imgs.length];
    }
    get w() { const im = this.img; return this.h * im.naturalWidth / im.naturalHeight; }
    get mirrored() { return this.facing < 0; }
    pix() { // l'image en gros pixels de cet acteur, ou null en mode dessin
      const S = D2J.PIX; if (!S) return null;
      const p = D2J.pixelize(this.img, 0, Math.max(4, Math.round(this.h / S.px)), S);
      return p === this.img ? null : p;
    }
    box() { // le rectangle où l'image est dessinée (hors petits sautillements)
      const p = this.pix();
      if (p) {
        const px = D2J.PIX.px, snap = v => Math.round(v / px) * px, w = p.naturalWidth * px, h = p.naturalHeight * px;
        return { x: snap(this.x - w / 2), y: snap(this.y - h + p.pad * px), w, h };
      }
      const w = this.w; return { x: this.x - w / 2, y: this.y - this.h, w, h: this.h };
    }
    feet() { // la zone des pieds : c'est elle qui bute contre les murs
      const w = Math.min(this.w * .5, D2J.T * .8), h = Math.min(this.h * .3, D2J.T * .6);
      return { x: this.x - w / 2, y: this.y - h, w, h };
    }
    body() { // le corps entier (vue de côté) : il bute contre les murs et le plafond
      const w = Math.min(this.w * .55, D2J.T * .9);
      return { x: this.x - w / 2, y: this.y - this.h * .92, w, h: this.h * .92 };
    }
    animate(dt) {
      this.t += dt;
      if (this.moving) {
        this.walk += dt; this.frameClock += dt;
        if (this.imgs.length > 1 && this.frameClock > (this.frameTime || .12)) { this.frame++; this.frameClock = 0; }
      } else { this.walk = 0; if (this.imgs.length > 1 && this.role === "heros") this.frame = 0; }
      if (this.inv > 0) this.inv -= dt;
      if (this.attackT > 0) this.attackT -= dt;
      if (this.hitT > 0) this.hitT -= dt;
    }
    pose() { // petits mouvements qui donnent vie au dessin
      const h = this.h; let rot = 0, bob = 0, sx = 1, sy = 1;
      if (this.role === "objet") { bob = Math.sin(this.t * 3) * h * .06 + h * .06; rot = Math.sin(this.t * 2) * .06; }
      else if (this.moving && this.imgs.length <= 1) { const p = this.walk * 11; rot = Math.sin(p) * .09; bob = Math.abs(Math.sin(p)) * h * .05; }
      else if (!this.moving && this.onGround !== false) { sy = 1 + Math.sin(this.t * 2.2) * .018; sx = 1 - Math.sin(this.t * 2.2) * .01; }
      if (this.role === "heros" && !this.onGround && this.vy) { sy = 1 + Math.max(-.06, Math.min(.08, -this.vy / 9000)); sx = 2 - sy; }
      if (this.attackT > 0 && !(this.anims && this.anims.attaque && this.anims.attaque.length)) { const k = this.attackT / this.attackDur; rot += Math.sin(k * Math.PI) * .18 * this.facing; }
      if (this.flying && this.role !== "heros") bob = Math.sin(this.t * 4) * h * .08;
      return { rot, bob, sx, sy };
    }
    hidden() { return this.mort || this.inv > 0 && this.role === "heros" && Math.floor(this.inv * 12) % 2; }
    draw(ctx, shadow = true) {
      if (this.hidden()) return;
      const im = this.img, h = this.h, w = this.w, P = this.pose();
      if (shadow) {
        ctx.save(); ctx.fillStyle = "rgba(40,25,5,.18)";
        ctx.beginPath(); ctx.ellipse(this.x, this.y, w * .36, h * .045, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      ctx.save();
      ctx.translate(this.x, this.y - P.bob); ctx.rotate(P.rot); ctx.scale(P.sx * this.facing, P.sy);
      ctx.drawImage(im, -w / 2, -h, w, h);
      if (this.hitT > 0) { const s = silhouette(im); if (s) { ctx.globalAlpha = Math.min(1, this.hitT * 6); ctx.drawImage(s, -w / 2, -h, w, h); } }
      ctx.restore();
    }
    drawPixel(g, px, S, shadow = true) { // g est à l'échelle 1/px : on dessine en coordonnées du jeu, calées sur la grille
      if (this.hidden()) return;
      const p = this.pix();
      if (!p) return this.draw(g, shadow);
      const snap = v => Math.round(v / px) * px, B = this.box();
      let bob = 0;
      if (this.role === "objet") bob = (Math.floor(this.t * 2.5) % 2) * px;
      else if (this.moving && this.imgs.length <= 1) bob = (Math.floor(this.walk * 7) % 2) * px;
      if (shadow) { const sw = snap(this.w * .34); g.fillStyle = "rgba(40,25,5,.2)"; g.fillRect(snap(this.x) - sw, snap(this.y) - px, 2 * sw, px); }
      const Y = B.y - bob, flash = this.hitT > 0 && silhouette(p);
      const put = im => { if (this.facing < 0) { g.save(); g.translate(B.x + B.w, Y); g.scale(-1, 1); g.drawImage(im, 0, 0, B.w, B.h); g.restore(); } else g.drawImage(im, B.x, Y, B.w, B.h); };
      put(p);
      if (flash && Math.floor(this.hitT * 20) % 2 === 0) put(flash);
    }
  }
  D2J.Actor = Actor;
})(window.D2J);
