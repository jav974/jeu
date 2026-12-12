/* dessin2jeu · moteur · sons
   Bruitages 8 bits synthétisés (aucun fichier nécessaire), sons enregistrés au micro,
   et un petit séquenceur de musique en boucle. */
"use strict";
(D2J => {
  // o = forme d'onde, n = notes (Hz), d = durée d'une note, s = glissé (fréquence finale ÷ initiale),
  // v = volume, b = bruit (0 à 1), f/fe = filtre du bruit (début, fin)
  const PRESETS = D2J.SONS = {
    piece:     { o: "square", n: [988, 1319], d: .07, v: .07, label: "🪙 pièce" },
    miam:      { o: "square", n: [660, 990], d: .09, v: .07, label: "😋 miam" },
    saut:      { o: "square", n: [300], d: .14, s: 2.2, v: .05, label: "🦘 saut" },
    tir:       { o: "sawtooth", n: [1400], d: .16, s: .15, v: .045, label: "🔫 laser" },
    boule:     { o: "triangle", n: [500], d: .2, s: .4, v: .08, b: .4, f: 2000, fe: 300, label: "🔥 boule de feu" },
    coup:      { o: "triangle", n: [180], d: .1, s: .5, v: .05, b: .9, f: 6000, fe: 800, label: "⚔️ coup d'épée" },
    explosion: { o: "sine", n: [90], d: .5, s: .3, v: .1, b: 1, f: 1800, fe: 80, label: "💥 explosion" },
    degat:     { o: "sawtooth", n: [240], d: .2, s: .4, v: .07, label: "🤕 aïe" },
    aie:       { o: "sawtooth", n: [220, 150], d: .16, v: .07, label: "😣 aïe (2 notes)" },
    vaincu:    { o: "square", n: [700], d: .18, s: .15, v: .05, b: .5, f: 3000, fe: 400, label: "👻 ennemi vaincu" },
    powerup:   { o: "square", n: [523, 659, 784, 1047, 1319], d: .06, v: .06, label: "✨ bonus" },
    vie:       { o: "triangle", n: [784, 988, 1319], d: .1, v: .1, label: "❤️ vie en plus" },
    gagne:     { o: "triangle", n: [523, 659, 784, 1047], d: .15, v: .12, label: "🏆 victoire" },
    perdu:     { o: "triangle", n: [392, 330, 262, 196], d: .2, v: .1, label: "💀 perdu" },
    boss:      { o: "sawtooth", n: [110, 104, 98], d: .3, s: .7, v: .09, b: .3, f: 400, fe: 100, label: "🐉 boss" },
    porte:     { o: "sine", n: [440, 660, 880], d: .1, v: .1, label: "🚪 porte" },
    bip:       { o: "sine", n: [880], d: .05, v: .06, label: "🔹 bip" },
    rebond:    { o: "sine", n: [200], d: .12, s: 3, v: .08, label: "🏀 boing" },
    magie:     { o: "sine", n: [1047, 1319, 1568, 2093, 1568, 2093], d: .05, v: .05, label: "🪄 magie" },
    clic:      { o: "square", n: [1200], d: .02, v: .03, label: "🖱️ clic" },
  };
  // quel son pour quel moment du jeu, quand rien n'est choisi
  D2J.MOMENTS = {
    miam: ["😋 on attrape un objet", "miam"], aie: ["🤕 on est touché", "aie"], saut: ["🦘 on saute", "saut"],
    attaque: ["⚔️ coup d'épée", "coup"], tir: ["🔥 on tire", "boule"], vaincu: ["👻 un ennemi est vaincu", "vaincu"],
    boss: ["🐉 le boss arrive", "boss"], niveau: ["🚪 niveau suivant", "porte"], bonus: ["✨ bonus", "powerup"],
    gagne: ["🏆 gagné", "gagne"], perdu: ["💀 perdu", "perdu"],
  };

  /* ------------------------------------------------------------- musique
     Une note par pas (une croche). « - » = silence. Batterie : k = grosse caisse, s = caisse claire, h = charleston. */
  const MUSIQUES = D2J.MUSIQUES = {
    aventure: { label: "🗺️ aventure", tempo: 138, instrument: "carre",
      melodie: "C5 - E5 G5 - E5 C5 - D5 - F5 A5 - F5 D5 - E5 - G5 C6 - G5 E5 - D5 - B4 G4 - B4 D5 -",
      basse: "C3 - C3 - C3 - C3 - D3 - D3 - D3 - D3 - E3 - E3 - E3 - E3 - G2 - G2 - G2 - G2 -",
      batterie: "k-h-s-h-k-h-s-h-" },
    calme: { label: "🌙 calme", tempo: 88, instrument: "triangle",
      melodie: "E5 - - G5 - - A5 - G5 - E5 - D5 - - - C5 - - E5 - - G5 - E5 - D5 - C5 - - -",
      basse: "C3 - - - - - - - A2 - - - - - - - F2 - - - - - - - G2 - - - - - - -",
      batterie: "h-------h-------" },
    rapide: { label: "⚡ rapide", tempo: 168, instrument: "carre",
      melodie: "A4 C5 E5 A5 G5 E5 C5 E5 F4 A4 C5 F5 E5 C5 A4 C5 G4 B4 D5 G5 F5 D5 B4 D5 E4 G#4 B4 E5 D5 B4 G#4 B4",
      basse: "A2 - A3 - A2 - A3 - F2 - F3 - F2 - F3 - G2 - G3 - G2 - G3 - E2 - E3 - E2 - E3 -",
      batterie: "k-hsk-hsk-hsk-ss" },
    boss: { label: "🐉 boss", tempo: 152, instrument: "dent",
      melodie: "A4 - A4 C5 - A4 E5 - D#5 - D5 - C5 - B4 - A4 - A4 C5 - A4 F5 - E5 - D#5 - E5 - - -",
      basse: "A2 A2 A2 A2 A2 A2 A2 A2 F2 F2 F2 F2 E2 E2 E2 E2",
      batterie: "k-s-k-k-s-k-s-ss" },
    mystere: { label: "🔮 mystère", tempo: 100, instrument: "sinus",
      melodie: "E5 - - - D#5 - - - E5 - B4 - - - - - D5 - - - C5 - - - A4 - - - - - - -",
      basse: "A2 - - - - - - - - - - - - - - - F2 - - - - - - - E2 - - - - - - -",
      batterie: "h---h---h---h-h-" },
    fete: { label: "🎉 fête", tempo: 128, instrument: "carre",
      melodie: "G4 C5 E5 C5 G4 C5 E5 G5 F5 D5 B4 D5 F5 D5 B4 G4 A4 C5 F5 C5 A4 C5 F5 A5 G5 E5 C5 E5 G5 - - -",
      basse: "C3 - G2 - C3 - G2 - G2 - D3 - G2 - D3 - F2 - C3 - F2 - C3 - C3 - G2 - C3 - - -",
      batterie: "k-s-k-s-k-skk-s-" },
  };
  const WAVES = { carre: "square", triangle: "triangle", dent: "sawtooth", sinus: "sine" };
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const freq = n => { // "C#4" → Hz
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); if (!m) return 0;
    const k = NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (+m[3] + 1) * 12;
    return 440 * 2 ** ((k - 69) / 12);
  };
  const tokens = s => (s || "").split(/[\s|]+/).filter(Boolean);
  D2J.musiqueDe = spec => typeof spec === "string" ? MUSIQUES[spec] || null : spec || null;

  class Sounds {
    constructor(sons) { this.sons = sons || {}; this.ac = null; this.files = new Map(); this.muted = false; this.music = null; }
    ctx() {
      if (!this.ac) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { this.ac = new AC(); this.out = this.ac.createGain(); this.out.connect(this.ac.destination); } }
      if (this.ac && this.ac.state === "suspended") this.ac.resume().catch(() => {});
      return this.ac;
    }
    noise() {
      if (!this._noise) { const ac = this.ac, b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this._noise = b; }
      return this._noise;
    }
    synth(p, opt = {}) {
      const ac = this.ctx(); if (!ac || this.muted) return;
      const pitch = opt.hauteur || 1, len = opt.duree || 1, vol = (p.v || .07) * (opt.volume ?? 1);
      let t = ac.currentTime + .005; const total = p.n.length * p.d * len * .85 + p.d * len * .15;
      for (const f of p.n) {
        const o = ac.createOscillator(), g = ac.createGain(), d = p.d * len;
        o.type = p.o || "square"; o.frequency.setValueAtTime(f * pitch, t);
        if (p.s) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * pitch * p.s), t + d);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * (1 - (p.b || 0) * .6), t + .005); g.gain.exponentialRampToValueAtTime(.0005, t + d);
        o.connect(g).connect(this.out); o.start(t); o.stop(t + d + .02); t += d * .85;
      }
      if (p.b) {
        const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), t0 = ac.currentTime + .005;
        s.buffer = this.noise(); fl.type = "bandpass"; fl.Q.value = .8;
        fl.frequency.setValueAtTime(p.f || 2000, t0); fl.frequency.exponentialRampToValueAtTime(p.fe || p.f || 2000, t0 + total);
        g.gain.setValueAtTime(vol * p.b * 2.2, t0); g.gain.exponentialRampToValueAtTime(.0005, t0 + total);
        s.connect(fl).connect(g).connect(this.out); s.start(t0); s.stop(t0 + total + .02);
      }
    }
    play(kind) {
      if (this.muted) return;
      let v = this.sons[kind];
      if (v === false || v === "aucun") return;
      if (v == null) v = D2J.MOMENTS[kind] ? D2J.MOMENTS[kind][1] : kind;
      let opt = {};
      if (typeof v === "object") {
        if (Array.isArray(v.n)) return this.synth(v, v); // un bruitage fabriqué (labo des sons) : { o, n, d, s, v, b, f, fe }
        opt = v; v = v.preset || v.son || "bip";
      }
      if (typeof v === "string" && v.startsWith("preset:")) v = v.slice(7);
      if (PRESETS[v]) return this.synth(PRESETS[v], opt);
      // un fichier (voix enregistrée) : on garde un exemplaire prêt et on le clone pour pouvoir le superposer
      if (!this.files.has(v)) { const a = new Audio(v); a.preload = "auto"; this.files.set(v, a); }
      const a = this.files.get(v).cloneNode(); a.volume = Math.min(1, opt.volume ?? 1); a.play().catch(() => {});
    }
    /* --- musique */
    startMusic(spec) {
      spec = D2J.musiqueDe(spec);
      if (this.music && this.music.spec === spec) return;
      this.stopMusic();
      const ac = this.ctx(); if (!spec || !ac) return;
      const step = 60 / (spec.tempo || 120) / 2, tracks = [tokens(spec.melodie), tokens(spec.basse), tokens(spec.batterie && spec.batterie.split("").join(" "))];
      const m = this.music = { spec, i: 0, next: ac.currentTime + .08, vol: spec.volume ?? 1 };
      const wave = WAVES[spec.instrument] || spec.instrument || "square";
      const note = (f, t, d, type, v) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.setValueAtTime(v, t + d * .6); g.gain.exponentialRampToValueAtTime(.0005, t + d);
        o.connect(g).connect(this.out); o.start(t); o.stop(t + d + .02);
      };
      const drum = (k, t) => {
        if (k === "k") { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + .12); g.gain.setValueAtTime(.12 * m.vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .14); o.connect(g).connect(this.out); o.start(t); o.stop(t + .15); return; }
        const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), d = k === "s" ? .12 : .04;
        s.buffer = this.noise(); fl.type = k === "s" ? "bandpass" : "highpass"; fl.frequency.value = k === "s" ? 1800 : 7000;
        g.gain.setValueAtTime((k === "s" ? .06 : .025) * m.vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
        s.connect(fl).connect(g).connect(this.out); s.start(t); s.stop(t + d + .01);
      };
      m.timer = setInterval(() => {
        if (this.muted || ac.state !== "running") { m.next = ac.currentTime + .05; return; }
        while (m.next < ac.currentTime + .15) {
          const [mel, bas, bat] = tracks;
          if (mel.length) { const n = mel[m.i % mel.length]; if (freq(n)) note(freq(n), m.next, step * .95, wave, .035 * m.vol); }
          if (bas.length) { const n = bas[m.i % bas.length]; if (freq(n)) note(freq(n), m.next, step * .9, "triangle", .06 * m.vol); }
          if (bat.length) { const n = bat[m.i % bat.length]; if ("ksh".includes(n)) drum(n, m.next); }
          m.i++; m.next += step;
        }
      }, 30);
    }
    changeMusic(spec) { // change de morceau sans revenir au début (pour composer pendant que ça joue)
      const m = this.music, pos = m && { i: m.i, next: m.next };
      this.stopMusic(); if (!spec) return; this.startMusic(spec);
      if (pos && this.music) Object.assign(this.music, pos);
    }
    stopMusic() { if (this.music) { clearInterval(this.music.timer); this.music = null; } }
  }
  D2J.Sounds = Sounds;
})(window.D2J);
