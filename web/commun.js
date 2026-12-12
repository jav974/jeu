/* dessin2jeu · ce que partagent les pages (éditeur, studio, sons, niveaux, jouer)
   - le jeu ouvert : mes-jeux/<nom>/jeu.json, enregistré par le serveur, surveillé pour se
     recharger tout seul quand il change sur le disque (par une autre page ou par Claude) ;
   - la bibliothèque des dessins détourés (out/manifest.js) ;
   - l'export en un seul fichier HTML ;
   - la barre de navigation entre les outils. */
"use strict";
window.D2Web = (() => {
  const params = new URLSearchParams(location.search);
  const API = location.protocol.startsWith("http");
  const OUT = (params.get("out") || "/out/").replace(/^\.\.\//, "/");
  let NOM = params.get("jeu") || "";

  /* --- JSON lisible : les petites listes restent sur une ligne, les cartes une ligne par rangée */
  function joli(v, ind = "") {
    const next = ind + "  ";
    if (Array.isArray(v)) {
      if (!v.length) return "[]";
      const one = "[" + v.map(x => JSON.stringify(x)).join(", ") + "]";
      if (v.every(x => x === null || typeof x !== "object") && one.length + ind.length < 100) return one;
      return "[\n" + v.map(x => next + joli(x, next)).join(",\n") + "\n" + ind + "]";
    }
    if (v && typeof v === "object") {
      const keys = Object.keys(v).filter(k => v[k] !== undefined);
      if (!keys.length) return "{}";
      const one = "{ " + keys.map(k => JSON.stringify(k) + ": " + JSON.stringify(v[k])).join(", ") + " }";
      if (one.length + ind.length < 100 && keys.every(k => v[k] === null || typeof v[k] !== "object" || (Array.isArray(v[k]) && v[k].every(x => typeof x !== "object")))) return one;
      return "{\n" + keys.map(k => next + JSON.stringify(k) + ": " + joli(v[k], next)).join(",\n") + "\n" + ind + "}";
    }
    return JSON.stringify(v);
  }

  /* --- le jeu ouvert */
  const listeners = new Set();
  let lastText = "", saveTimer = null, pending = null, polling = null;
  async function listeJeux() { if (!API) return []; try { return await (await fetch("/api/jeux")).json(); } catch { return []; } }
  async function creerJeu(titre, depuis) {
    const r = await fetch("/api/jeux", { method: "POST", body: JSON.stringify({ titre, depuis }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error); return j.nom;
  }
  async function ouvrir(nom) {
    if (!nom) { // le dernier jeu modifié
      const mine = (await listeJeux()).filter(g => g.dossier === "mes-jeux").sort((a, b) => b.modifie - a.modifie);
      nom = mine.length ? mine[0].nom : await creerJeu("Mon jeu");
      const u = new URL(location.href); u.searchParams.set("jeu", nom); history.replaceState(null, "", u);
    }
    NOM = nom;
    const r = await fetch(`/mes-jeux/${nom}/jeu.json`);
    if (!r.ok) throw new Error(`Le jeu « ${nom} » n'existe pas (mes-jeux/${nom}/jeu.json).`);
    lastText = await r.text();
    let data; try { data = JSON.parse(lastText); } catch (e) { throw new Error(`jeu.json n'est pas un JSON valide : ${e.message}`); }
    surveiller();
    return D2J.normaliser(data);
  }
  function propre(jeu) { // on n'enregistre pas les adresses temporaires du navigateur
    const s = structuredClone(jeu), ok = v => typeof v !== "string" || !v.startsWith("blob:");
    for (const k of ["heros", "objets"]) s[k] = (s[k] || []).filter(ok);
    s.ennemis = (s.ennemis || []).filter(e => ok(typeof e === "object" && e ? e.image : e));
    if (!ok(s.decor)) s.decor = null;
    for (const k of Object.keys(s.animations || {})) s.animations[k] = s.animations[k].filter(ok);
    return s;
  }
  function enregistrer(jeu, delay = 300) { // enregistre (un peu plus tard, pour grouper les changements)
    pending = jeu; clearTimeout(saveTimer);
    return new Promise(ok => { saveTimer = setTimeout(async () => { await flush(); ok(); }, delay); });
  }
  async function flush() {
    if (!pending || !NOM) return; const text = joli(propre(pending)) + "\n"; pending = null;
    if (text === lastText) return;
    lastText = text;
    try { const r = await fetch(`/api/jeux/${NOM}`, { method: "PUT", body: text }); if (!r.ok) throw new Error((await r.json()).error); }
    catch (e) { console.error(e); toast("😕 Enregistrement impossible : " + e.message, 5000); }
  }
  addEventListener("beforeunload", () => { if (pending) navigator.sendBeacon && flush(); });
  function surveiller() { // si jeu.json change sur le disque (Claude, une autre page) → on recharge
    if (polling || !API) return;
    polling = setInterval(async () => {
      if (pending || document.hidden) return;
      try {
        const r = await fetch(`/mes-jeux/${NOM}/jeu.json`); if (!r.ok) return;
        const text = await r.text();
        if (text === lastText) return;
        let data; try { data = JSON.parse(text); } catch { return; } // en cours d'écriture
        lastText = text;
        for (const f of listeners) f(D2J.normaliser(data));
      } catch {}
    }, 900);
  }
  const quandChange = f => listeners.add(f);
  async function envoyerFichier(chemin, blob) {
    const r = await fetch(`/api/jeux/${NOM}/fichier?chemin=${encodeURIComponent(chemin)}`, { method: "POST", body: blob });
    const j = await r.json(); if (!r.ok) throw new Error(j.error); return j.url;
  }

  /* --- la bibliothèque des dessins détourés */
  function bibliotheque() {
    return new Promise(resolve => {
      const s = document.createElement("script");
      s.src = OUT + "manifest.js?" + Date.now();
      s.onload = () => {
        const list = [];
        for (const e of window.D2J_MANIFEST || []) {
          for (const f of e.sprites) list.push({ src: OUT + e.dir + "/" + f, name: e.name, kind: "sprite" });
          if (e.decor) list.push({ src: OUT + e.dir + "/" + e.decor, name: e.name, kind: "decor" });
        }
        resolve(list);
      };
      s.onerror = () => resolve([]);
      document.head.appendChild(s);
    });
  }
  async function imagesDuJeu() { // les images rangées dans mes-jeux/<nom>/images/ (créées par le studio)
    try { const r = await fetch(`/api/jeux/${NOM}/fichiers?dossier=images`); if (r.ok) return (await r.json()).map(u => ({ src: u, name: u.split("/").pop(), kind: /decor/i.test(u) ? "decor" : "sprite" })); } catch {}
    return [];
  }

  /* --- export : un seul fichier HTML qui contient tout */
  const blobToDataURL = blob => new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(blob); });
  async function exporter(jeu) {
    const data = propre(D2J.normaliser(jeu)), cache = new Map();
    const conv = async src => {
      if (typeof src !== "string" || !src || src.startsWith("data:") || D2J.SONS[src] || src.startsWith("preset:")) return src;
      if (!/^(\/|blob:|https?:|\.\.?\/)/.test(src) || src === "aucun") return src;
      if (!cache.has(src)) cache.set(src, fetch(src).then(r => { if (!r.ok) throw new Error("fichier introuvable : " + src); return r.blob(); }).then(blobToDataURL));
      return cache.get(src);
    };
    const walk = async v => { // remplace toutes les adresses de fichiers par leur contenu
      if (Array.isArray(v)) return Promise.all(v.map(walk));
      if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = k === "carte" ? x : await walk(x); return o; }
      return conv(v);
    };
    const { modules = [], ...rest } = data;
    const packed = await walk(rest); packed.modules = [];
    const code = [];
    for (const f of D2J.FICHIERS) code.push(await (await fetch(new URL("moteur/" + f, document.baseURI))).text());
    for (const m of modules) code.push(await (await fetch(m)).text());
    const title = (jeu.titre || "Mon jeu").replace(/[<>&"]/g, "");
    const esc = s => s.replace(/<\/script/gi, "<\\/script");
    return { name: fichier(title) + ".html", html: `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22%3E%3Ctext y=%22.9em%22 font-size=%2290%22%3E🎮%3C/text%3E%3C/svg%3E">
<!-- Jeu créé avec dessin2jeu. Tu peux donner ce fichier à Claude et lui demander de le modifier ! -->
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#16121f;font:16px ui-rounded,system-ui,sans-serif;color:#e9ecef}
main{width:min(96vw,160vh)}canvas{width:100%;aspect-ratio:16/9;border-radius:16px;background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.4);outline:none;display:block}p{color:#adb5bd;text-align:center}</style>
</head><body><main><canvas id="c" width="960" height="540" tabindex="0"></canvas><p>Clique sur le jeu, puis joue au clavier · P pause · M son</p></main>
<script>window.D2J = window.D2J || {};</script>
${code.map(c => "<script>" + esc(c) + "</script>").join("\n")}
<script>const jeu = ${esc(JSON.stringify(packed))};
if (jeu.ecrans && jeu.ecrans.titre === null) jeu.ecrans.titre = { texte: jeu.titre };
D2J.play(document.getElementById("c"), jeu).then(g => window.game = g);<\/script>
</body></html>` };
  }
  const fichier = t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "mon-jeu";
  async function telecharger(jeu) {
    const { name, html } = await exporter(jeu);
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = name; a.click();
    return name;
  }

  /* --- petits outils d'interface */
  function toast(msg, ms = 2600) {
    let t = document.getElementById("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), ms);
  }
  const PAGES = [
    ["editeur.html", "🎮 Mon jeu"], ["studio.html", "🧑‍🎨 Studio des persos"], ["sons.html", "🔊 Labo des sons"],
    ["niveaux.html", "🗺️ Niveaux"], ["jouer.html", "▶️ Jouer en grand"],
  ];
  function nav(el) { // la barre d'onglets entre les outils, en gardant le jeu ouvert
    const here = location.pathname.split("/").pop() || "editeur.html";
    el.innerHTML = PAGES.map(([p, label]) => {
      const u = new URL(p, location.href); if (NOM) u.searchParams.set("jeu", NOM); if (params.get("out")) u.searchParams.set("out", params.get("out"));
      return `<a href="${u.pathname + u.search}"${p === here ? ' class="on"' : ""}>${label}</a>`;
    }).join("");
  }
  async function choixDuJeu(select, onNew) { // le menu « quel jeu ? » en haut des pages
    const jeux = await listeJeux();
    select.innerHTML = jeux.filter(g => g.dossier === "mes-jeux").map(g => `<option value="${g.nom}"${g.nom === NOM ? " selected" : ""}>${g.titre}</option>`).join("")
      + `<option value="+">➕ Nouveau jeu…</option>` + jeux.filter(g => g.dossier === "exemples").map(g => `<option value="exemples/${g.nom}">📦 Copier l'exemple « ${g.titre} »</option>`).join("");
    select.onchange = async () => {
      const v = select.value; let nom = v;
      if (v === "+") { const t = prompt("Comment s'appelle ton nouveau jeu ?", "Mon nouveau jeu"); if (!t) { select.value = NOM; return; } nom = await creerJeu(t); }
      else if (v.startsWith("exemples/")) nom = await creerJeu("", v);
      const u = new URL(location.href); u.searchParams.set("jeu", nom); location.href = u;
    };
  }
  return { API, OUT, get NOM() { return NOM; }, joli, ouvrir, enregistrer, flush, quandChange, envoyerFichier, bibliotheque, imagesDuJeu,
    listeJeux, creerJeu, exporter, telecharger, toast, nav, choixDuJeu, blobToDataURL, fichier };
})();
