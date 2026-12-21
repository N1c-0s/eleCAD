// eleCAD — éditeur de plans électriques (JavaScript sans dépendance).
// Unités du plan : centimètres. Les données vivent dans `doc` ; tout changement
// validé passe par commit() (historique + sauvegarde locale).
{
  const $ = (s) => document.querySelector(s);
  const svg = $('#plan');
  const C = {
    murs: $('#c-murs'), cotes: $('#c-cotes'), liens: $('#c-liens'),
    items: $('#c-items'), sel: $('#c-sel'), apercu: $('#c-apercu'), fond: $('#c-fond'),
  };
  const COULEURS = ['#e8452c', '#2f7dd1', '#2e9e5b', '#b04fc4', '#e08a00', '#0f9aa6', '#c2366f', '#6b7a1f', '#5560d8', '#8a5a2b', '#d65db1', '#3c8d93'];
  const CLE = 'elecad.plan.v1';
  const CLE_IMG = 'elecad.images.v1';

  let doc;
  let hist = [], hpos = -1;
  let sel = null;            // { k: 'item' | 'mur' | 'lien', id }
  let outil = 'select';      // select | mur | lien | pose
  let poseType = null;
  let vue = { x: -100, y: -100, w: 1400 };
  let trace = null, traceDebut = null;
  let attente = null;        // premier élément d'une liaison
  let drag = null;
  let espace = false;
  let numCache = null;
  let niv = null;            // niveau affiché
  let images = {};           // images de fond (hors historique) : id -> dataURL
  let calib = null;          // points de calibrage du fond
  let mode = 'plan';         // plan | uni
  let uniZoom = 1;

  const uid = () => Math.random().toString(36).slice(2, 9);
  const coche = (id) => $('#' + id).checked;
  const r10 = (v) => Math.round(v / 10) * 10;
  const kind = (it) => SYMBOLES[it.type]?.kind || 'divers';
  const item = (id) => doc.items.find((i) => i.id === id);
  const mursN = (n = niv) => doc.murs.filter((m) => m.niv === n);
  const itemsN = (n = niv) => doc.items.filter((i) => i.niv === n);
  const niveau = (n = niv) => doc.niveaux.find((x) => x.id === n) || doc.niveaux[0];
  const mur = (id) => doc.murs.find((m) => m.id === id);
  const circuit = (id) => doc.circuits.find((c) => c.id === id);
  const longueur = (m) => Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
  const metres = (cm) => (cm / 100).toFixed(2).replace('.', ',') + ' m';
  const echelle = () => vue.w / Math.max(1, svg.clientWidth);
  const normAngle = (a) => Math.round((((a % 360) + 540) % 360 - 180) * 10) / 10;

  /* ---------- Document, historique, sauvegarde ---------- */

  function vide() {
    return { titre: 'Mon plan', murs: [], items: [], liens: [], circuits: [], actif: null, tableau: tableauDefaut(), devis: devisDefaut(), niveaux: [{ id: 'n' + uid(), nom: 'Rez-de-chaussée', fond: null }] };
  }

  function exemple() {
    const d = vide();
    d.titre = 'Exemple — T2';
    const m = (x1, y1, x2, y2, t) => d.murs.push({ id: uid(), x1, y1, x2, y2, t });
    m(0, 0, 900, 0, 20); m(900, 0, 900, 600, 20); m(900, 600, 0, 600, 20); m(0, 600, 0, 0, 20);
    m(550, 0, 550, 600, 10); m(550, 350, 900, 350, 10);
    const c = (type, desc) => { const o = nouveauCircuit(d, type, COULEURS[d.circuits.length % COULEURS.length]); o.desc = desc; d.circuits.push(o); return o.id; };
    const ecl = c('eclairage', 'Éclairage séjour, salle d\u2019eau');
    const ecl2 = c('eclairage', 'Éclairage chambre');
    const pSej = c('prises', 'Prises séjour / cuisine');
    const pCh = c('prises', 'Prises chambre');
    const ll = c('dedie', 'Lave-linge');
    const lv = c('dedie', 'Lave-vaisselle');
    const cui = c('cuisson', 'Taque de cuisson');
    const ch = c('chauffage', 'Radiateurs');
    const ids = {};
    const it = (type, x, y, rot, circuitId, label = '', extra = {}) => {
      const o = { id: uid(), type, x, y, rot, circuit: circuitId || null, label, ...extra };
      d.items.push(o); return o.id;
    };
    it('porte', 150, 600, 0, null, '', { w: 90, t: 20 });
    it('porte', 550, 280, 90, null, '', { w: 80, t: 10 });
    it('porte', 550, 480, 90, null, '', { w: 80, t: 10 });
    it('fenetre', 250, 0, 0, null, '', { w: 160, t: 20 });
    it('fenetre', 725, 0, 0, null, '', { w: 120, t: 20 });
    it('texte', 300, 440, 0, null, 'Séjour / cuisine');
    it('texte', 725, 250, 0, null, 'Chambre');
    it('texte', 700, 550, 0, null, 'Salle d\u2019eau', { fs: 22 });
    it('tableau', 270, 570, 0, null, 'Tableau');
    ids.i1 = it('simple', 225, 570, 0, ecl);
    ids.p1 = it('point', 275, 290, 0, ecl);
    ids.i2 = it('simple', 575, 215, 90, ecl2);
    ids.p2 = it('point', 725, 160, 0, ecl2);
    ids.i3 = it('simple', 575, 405, 90, ecl);
    ids.p3 = it('point', 735, 470, 0, ecl);
    ids.a3 = it('applique', 650, 375, 180, ecl, 'Miroir');
    it('cuisson', 30, 150, 90, cui);
    it('prise', 30, 250, 90, pSej, 'Plan de travail');
    it('prise2', 30, 330, 90, pSej, 'Plan de travail');
    it('prise', 100, 30, 180, pSej);
    it('prise', 430, 30, 180, pSej);
    it('prise2', 525, 200, -90, pSej);
    it('prise', 400, 570, 0, pSej);
    it('prise', 870, 100, -90, pCh);
    it('prise', 870, 260, -90, pCh);
    it('prise2', 680, 325, 0, pCh, 'Bureau');
    it('rj45', 800, 325, 0, null);
    it('tv', 525, 420, -90, null);
    it('lavelinge', 870, 520, -90, ll);
    it('lavevaisselle', 30, 400, 90, lv);
    it('radiateur', 725, 30, 180, ch);
    it('radiateur', 30, 470, 90, ch);
    it('daaf', 450, 470, 0, null);
    d.liens.push({ id: uid(), a: ids.i1, b: ids.p1 }, { id: uid(), a: ids.i2, b: ids.p2 }, { id: uid(), a: ids.i3, b: ids.p3 }, { id: uid(), a: ids.i3, b: ids.a3 });
    d.actif = ecl;
    d.titre = 'Exemple — appartement 2 pièces';
    d.tableau.adresse = 'Rue de l\u2019Exemple 1, 1000 Bruxelles';
    repartir(d);
    return d;
  }

  function preparer(d) {
    migrer(d);
    if (!Array.isArray(d.niveaux) || !d.niveaux.length) d.niveaux = [{ id: 'n' + uid(), nom: 'Rez-de-chaussée', fond: null }];
    const n0 = d.niveaux[0].id;
    for (const o of [...d.murs, ...d.items]) if (!d.niveaux.some((n) => n.id === o.niv)) o.niv = n0;
    d.devis = Object.assign(devisDefaut(), d.devis || {});
    d.devis.options = Object.assign(devisDefaut().options, d.devis.options || {});
    return d;
  }

  function commit() {
    hist = hist.slice(0, hpos + 1);
    hist.push(JSON.stringify(doc));
    if (hist.length > 200) hist.shift();
    hpos = hist.length - 1;
    try { localStorage.setItem(CLE, hist[hpos]); } catch (e) { /* stockage indisponible */ }
    majBoutonsHist();
  }

  function restaurer(json) {
    doc = JSON.parse(json);
    if (!doc.niveaux.some((n) => n.id === niv)) niv = doc.niveaux[0].id;
    if (sel && !trouverSel()) sel = null;
    if (attente && !item(attente)) attente = null;
    toutRendre();
  }

  function defaire() { if (hpos > 0) { hpos--; restaurer(hist[hpos]); persister(); majBoutonsHist(); } }
  function refaire() { if (hpos < hist.length - 1) { hpos++; restaurer(hist[hpos]); persister(); majBoutonsHist(); } }
  function persister() { try { localStorage.setItem(CLE, hist[hpos]); } catch (e) { /* rien */ } }
  function majBoutonsHist() {
    $('#annuler').disabled = hpos <= 0;
    $('#retablir').disabled = hpos >= hist.length - 1;
  }

  function charger(d) {
    doc = preparer(Object.assign(vide(), d));
    if (d.images) images = Object.assign(images, d.images);
    delete doc.images;
    niv = doc.niveaux[0].id;
    sel = null; attente = null; trace = null; calib = null;
    hist = []; hpos = -1;
    commit();
    toutRendre();
    ajuster();
  }

  function trouverSel() {
    if (!sel) return null;
    return sel.k === 'item' ? item(sel.id) : sel.k === 'mur' ? mur(sel.id) : doc.liens.find((l) => l.id === sel.id);
  }

  /* ---------- Vue (zoom / déplacement) ---------- */

  function appliquerVue() {
    const W = Math.max(1, svg.clientWidth), H = Math.max(1, svg.clientHeight);
    const h = vue.w * H / W;
    svg.setAttribute('viewBox', `${vue.x} ${vue.y} ${vue.w} ${h}`);
    const f = $('#fond');
    f.setAttribute('x', vue.x); f.setAttribute('y', vue.y);
    f.setAttribute('width', vue.w); f.setAttribute('height', h);
    svg.classList.toggle('loin', vue.w / W > 4);
    rendreSel();
  }

  function bornes(n = niv, avecFond = true) {
    const xs = [], ys = [];
    for (const m of mursN(n)) { xs.push(m.x1, m.x2); ys.push(m.y1, m.y2); }
    for (const i of itemsN(n)) { xs.push(i.x - 30, i.x + 30); ys.push(i.y - 30, i.y + 30); }
    const f = niveau(n)?.fond;
    if (avecFond && f && !xs.length) { xs.push(f.x, f.x + f.w); ys.push(f.y, f.y + f.h); }
    if (!xs.length) return null;
    return { x: Math.min(...xs), y: Math.min(...ys), X: Math.max(...xs), Y: Math.max(...ys) };
  }

  function ajuster() {
    const W = Math.max(1, svg.clientWidth), H = Math.max(1, svg.clientHeight);
    const b = bornes() || { x: 0, y: 0, X: 1000, Y: 700 };
    const pad = 90;
    const bw = b.X - b.x + pad * 2, bh = b.Y - b.y + pad * 2;
    vue.w = Math.max(bw, bh * W / H);
    const h = vue.w * H / W;
    vue.x = (b.x + b.X) / 2 - vue.w / 2;
    vue.y = (b.y + b.Y) / 2 - h / 2;
    appliquerVue();
  }

  function zoomer(f, cx, cy) {
    const W = Math.max(1, svg.clientWidth), H = Math.max(1, svg.clientHeight);
    if (cx === undefined) { cx = vue.x + vue.w / 2; cy = vue.y + (vue.w * H / W) / 2; }
    const nw = Math.min(30000, Math.max(120, vue.w * f));
    const k = nw / vue.w;
    vue.x = cx - (cx - vue.x) * k;
    vue.y = cy - (cy - vue.y) * k;
    vue.w = nw;
    appliquerVue();
  }

  function monde(e) {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const m = svg.getScreenCTM();
    return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  }

  /* ---------- Rendu ---------- */

  function couleurCircuit(id) { return circuit(id)?.couleur; }

  function htmlMurs(n) {
    return mursN(n).map((m) =>
      `<g data-k="mur" data-id="${m.id}"><line class="mur" x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke-width="${m.t}"/>` +
      `<line class="hit" x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke-width="${Math.max(m.t, 24)}"/></g>`).join('');
  }

  function rendreMurs() {
    C.murs.innerHTML = htmlMurs(niv);
    rendreCotes();
  }

  function cote(x1, y1, x2, y2, decal, cls = 'cote') {
    const L = Math.hypot(x2 - x1, y2 - y1);
    if (L < 30) return '';
    let a = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    const nx = -(y2 - y1) / L, ny = (x2 - x1) / L;
    const mx = (x1 + x2) / 2 - nx * decal, my = (y1 + y2) / 2 - ny * decal;
    if (a > 90 || a <= -90) a += 180;
    return `<text class="${cls}" x="${mx}" y="${my}" text-anchor="middle" dominant-baseline="central" transform="rotate(${a} ${mx} ${my})">${metres(L)}</text>`;
  }

  function htmlCotes(n) { return mursN(n).map((m) => cote(m.x1, m.y1, m.x2, m.y2, m.t / 2 + 14)).join(''); }
  function rendreCotes() { C.cotes.innerHTML = coche('cotes') ? htmlCotes(niv) : ''; }

  function cheminLien(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    const cx = (a.x + b.x) / 2 - dy / L * L * 0.18, cy = (a.y + b.y) / 2 + dx / L * L * 0.18;
    return `M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}`;
  }

  function rendreLiens() { C.liens.innerHTML = htmlLiens(niv); }

  function htmlLiens(n) {
    return doc.liens.map((l) => {
      const a = item(l.a), b = item(l.b);
      if (!a || !b || a.niv !== n || b.niv !== n) return '';
      const col = couleurCircuit(a.circuit) || couleurCircuit(b.circuit) || 'var(--ink)';
      const d = cheminLien(a, b);
      return `<g data-k="lien" data-id="${l.id}"><path class="lien" d="${d}" stroke="${col}"/><path class="hit" d="${d}" stroke-width="16"/></g>`;
    }).join('');
  }

  function dessinItem(it, sansEtiquette = false) {
    const S = SYMBOLES[it.type];
    if (!S) return '';
    const col = S.archi || it.type === 'texte' ? 'var(--ink)' : (couleurCircuit(it.circuit) || 'var(--ink)');
    const sx = it.flip ? -1 : 1;
    let hit;
    if (S.archi) {
      const L = it.w || (it.type === 'porte' ? 80 : 120), t = it.t || 20;
      hit = `<rect class="hit" fill="transparent" x="${-L / 2}" y="${-t / 2 - (it.type === 'porte' ? L : 0)}" width="${L}" height="${t + (it.type === 'porte' ? L : 0)}"/>`;
    } else if (it.type === 'texte') {
      const L = (it.label || 'Pièce').length * (it.fs || 28) * 0.6;
      hit = `<rect class="hit" fill="transparent" x="${-L / 2}" y="${-(it.fs || 28) * 0.7}" width="${L}" height="${(it.fs || 28) * 1.4}"/>`;
    } else {
      hit = `<circle class="hit" fill="transparent" r="24"/>`;
    }
    let g = `<g data-k="item" data-id="${it.id}" style="color:${col}"><g transform="translate(${it.x} ${it.y}) rotate(${it.rot || 0}) scale(${sx} 1)">${S.draw(it)}${hit}</g>`;
    if (!sansEtiquette && !S.archi && it.type !== 'texte') {
      const parts = [coche('reperes') ? numCache?.codes.get(it.id) : '', it.label].filter(Boolean);
      if (parts.length) {
        const r = (it.rot || 0) * Math.PI / 180;
        // Côté opposé au mur : (sin r, -cos r). L'ancrage suit cette direction.
        const ax = Math.sin(r), ay = -Math.cos(r);
        const horiz = Math.abs(ax) > 0.7;
        const ex = S.mural ? it.x + ax * (horiz ? 26 : 34) : it.x + 22;
        const ey = S.mural ? it.y + ay * (horiz ? 26 : 34) : it.y - 22;
        const anc = !S.mural ? 'start' : !horiz ? 'middle' : ax > 0 ? 'start' : 'end';
        g += `<text class="rep" x="${ex}" y="${ey}" text-anchor="${anc}" dominant-baseline="central" fill="${col}">${esc(parts.join(' · '))}</text>`;
      }
    }
    return g + '</g>';
  }

  function htmlItems(n) {
    // Les portes et fenêtres d'abord, pour qu'elles « percent » les murs sans masquer les symboles.
    const tri = itemsN(n).sort((a, b) => (SYMBOLES[b.type]?.archi ? 1 : 0) - (SYMBOLES[a.type]?.archi ? 1 : 0));
    return tri.map((it) => dessinItem(it)).join('');
  }

  function rendreItems() {
    numCache = numerotation(doc);
    C.items.innerHTML = htmlItems(niv);
  }

  function rendreFond() {
    const f = niveau()?.fond;
    const src = f && images[f.img];
    C.fond.innerHTML = src ? `<image href="${src}" x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" opacity="${f.op}" preserveAspectRatio="none" ${f.verrou ? 'pointer-events="none"' : 'data-k="fond" style="cursor:move"'}/>` : '';
  }

  function rendreNiveaux() {
    $('#niveaux').innerHTML = doc.niveaux.map((n) => `<button data-niv="${n.id}" aria-pressed="${n.id === niv}">${esc(n.nom)}</button>`).join('') +
      '<button data-niv="+" title="Ajouter un niveau" aria-label="Ajouter un niveau">+ Niveau</button>';
  }

  function rendreSel() {
    const s = echelle();
    let h = '';
    if (attente) {
      const a = item(attente);
      if (a) h += `<circle class="attente" cx="${a.x}" cy="${a.y}" r="${30}"/>`;
    }
    const o = trouverSel();
    if (o && sel.k === 'item') {
      const S = SYMBOLES[o.type];
      if (S?.archi || o.type === 'texte') {
        const L = (o.type === 'texte' ? (o.label || 'Pièce').length * (o.fs || 28) * 0.6 : (o.w || 80)) + 12;
        const H = o.type === 'texte' ? (o.fs || 28) * 1.5 : (o.t || 20) + 12;
        h += `<rect class="sel-box" x="${-L / 2}" y="${-H / 2}" width="${L}" height="${H}" transform="translate(${o.x} ${o.y}) rotate(${o.rot || 0})"/>`;
      } else {
        h += `<circle class="sel-box" cx="${o.x}" cy="${o.y}" r="28"/>`;
      }
    } else if (o && sel.k === 'mur') {
      h += `<line class="sel-mur" x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}"/>`;
      h += `<circle class="poignee" data-h="1" cx="${o.x1}" cy="${o.y1}" r="${7 * s}"/><circle class="poignee" data-h="2" cx="${o.x2}" cy="${o.y2}" r="${7 * s}"/>`;
    } else if (o && sel.k === 'lien') {
      const a = item(o.a), b = item(o.b);
      if (a && b) h += `<path class="sel-box" d="${cheminLien(a, b)}"/>`;
    }
    C.sel.innerHTML = h;
  }

  function toutRendre() {
    $('#titre').value = doc.titre || '';
    rendreNiveaux(); rendreFond();
    rendreMurs(); rendreLiens(); rendreItems(); rendreSel();
    rendrePanneaux();
  }

  /* ---------- Aimantation ---------- */

  function extremite(p, saufId) {
    const seuil = 14 * echelle();
    let best = null, bd = seuil;
    for (const m of mursN()) {
      if (m.id === saufId) continue;
      for (const q of [{ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 }]) {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bd) { bd = d; best = q; }
      }
    }
    return best;
  }

  function pointMur(p, libre, depart, saufId) {
    const q = { x: p.x, y: p.y };
    const ortho = depart && !libre;
    let horiz = false;
    if (ortho) {
      horiz = Math.abs(p.x - depart.x) > Math.abs(p.y - depart.y);
      if (horiz) q.y = depart.y; else q.x = depart.x;
    }
    const ext = extremite(p, saufId);
    if (ext) {
      if (!ortho) return { ...ext };
      if (horiz) q.x = ext.x; else q.y = ext.y;
      return q;
    }
    if (coche('aimant')) {
      if (!ortho || horiz) q.x = r10(q.x);
      if (!ortho || !horiz) q.y = r10(q.y);
    }
    return q;
  }

  function projection(p, m) {
    const dx = m.x2 - m.x1, dy = m.y2 - m.y1, L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2);
    let t = ((p.x - m.x1) * dx + (p.y - m.y1) * dy) / L2;
    t = Math.max(0, Math.min(1, t));
    return { s: t * L, L, ux: dx / L, uy: dy / L, d: Math.hypot(m.x1 + dx * t - p.x, m.y1 + dy * t - p.y) };
  }

  // Place un élément ; les symboles muraux se calent contre le mur le plus proche.
  function placer(it, q, libre) {
    const S = SYMBOLES[it.type];
    if (!libre && (S.mural || S.archi)) {
      let best = null;
      for (const m of mursN(it.niv || niv)) {
        const r = projection(q, m);
        const seuil = m.t / 2 + (S.archi ? 30 : 45);
        if (r.d < seuil && (!best || r.d < best.d)) best = { ...r, m };
      }
      if (best) {
        const { m, ux, uy, L } = best;
        let s = best.s;
        if (coche('aimant')) s = Math.round(s / 5) * 5;
        s = Math.max(0, Math.min(L, s));
        const px = m.x1 + ux * s, py = m.y1 + uy * s;
        let nx = -uy, ny = ux;
        const cote = (q.x - px) * nx + (q.y - py) * ny;
        if (cote < 0) { nx = -nx; ny = -ny; }
        if (S.archi) {
          let a = Math.atan2(uy, ux) * 180 / Math.PI;
          if (cote >= 0) a += 180;
          it.x = Math.round(px * 10) / 10; it.y = Math.round(py * 10) / 10;
          it.rot = normAngle(a); it.t = m.t;
        } else {
          const off = m.t / 2 + 20;
          it.x = Math.round((px + nx * off) * 10) / 10;
          it.y = Math.round((py + ny * off) * 10) / 10;
          it.rot = normAngle(Math.atan2(nx, -ny) * 180 / Math.PI);
        }
        return;
      }
    }
    it.x = coche('aimant') ? r10(q.x) : Math.round(q.x);
    it.y = coche('aimant') ? r10(q.y) : Math.round(q.y);
  }

  /* ---------- Murs liés : symboles accrochés et murs connectés suivent ---------- */

  // Symboles muraux, portes et fenêtres posés contre (ou dans) ce mur.
  function attaches(m) {
    const L = longueur(m);
    if (!L) return [];
    const ux = (m.x2 - m.x1) / L, uy = (m.y2 - m.y1) / L, a = Math.atan2(uy, ux) * 180 / Math.PI;
    const out = [];
    for (const it of itemsN(m.niv)) {
      const S = SYMBOLES[it.type];
      if (!S || !(S.mural || S.archi)) continue;
      const vx = it.x - m.x1, vy = it.y - m.y1;
      const s = vx * ux + vy * uy, d = -vx * uy + vy * ux;
      if (s < -1 || s > L + 1) continue;
      if (S.archi ? Math.abs(d) > 3 : Math.abs(Math.abs(d) - (m.t / 2 + 20)) > 3) continue;
      out.push({ id: it.id, s, e: L - s, d, dr: (it.rot || 0) - a, archi: !!S.archi });
    }
    return out;
  }

  // Replace les symboles accrochés ; « debut » : l'origine du mur a bougé, on garde la distance à l'extrémité.
  function suivre(m, att, quoi) {
    const L = longueur(m);
    if (!L) return;
    const ux = (m.x2 - m.x1) / L, uy = (m.y2 - m.y1) / L, a = Math.atan2(uy, ux) * 180 / Math.PI;
    for (const at of att) {
      const it = item(at.id);
      if (!it) continue;
      const s = Math.max(0, Math.min(L, quoi === 'debut' ? L - at.e : at.s));
      const d = at.archi ? 0 : Math.sign(at.d) * (m.t / 2 + 20);
      it.x = Math.round((m.x1 + ux * s - uy * d) * 10) / 10;
      it.y = Math.round((m.y1 + uy * s + ux * d) * 10) / 10;
      it.rot = normAngle(a + at.dr);
      if (at.archi) it.t = m.t;
    }
  }

  // À appeler avant de modifier un mur : quoi = 'tout' (déplacement), 'debut' ou 'fin' (extrémité).
  function preparerMur(m, quoi) {
    const bouts = quoi === 'tout' ? ['1', '2'] : quoi === 'debut' ? ['1'] : ['2'];
    const joints = [];
    for (const k of bouts) {
      const P = k === '1' ? { x: m.x1, y: m.y1 } : { x: m.x2, y: m.y2 };
      for (const w of mursN(m.niv)) {
        if (w.id === m.id) continue;
        for (const kk of ['1', '2']) {
          const Q = kk === '1' ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 };
          if (Math.hypot(P.x - Q.x, P.y - Q.y) < 1) joints.push({ w, k, kk, att: attaches(w) });
        }
      }
    }
    return { m, quoi, att: attaches(m), joints };
  }

  function appliquerMur(ctx) {
    const { m } = ctx;
    suivre(m, ctx.att, ctx.quoi);
    for (const j of ctx.joints) {
      const P = j.k === '1' ? { x: m.x1, y: m.y1 } : { x: m.x2, y: m.y2 };
      if (j.kk === '1') { j.w.x1 = P.x; j.w.y1 = P.y; } else { j.w.x2 = P.x; j.w.y2 = P.y; }
      suivre(j.w, j.att, j.kk === '1' ? 'debut' : 'fin');
    }
  }

  /* ---------- Niveaux ---------- */

  const NOMS_NIVEAUX = ['Rez-de-chaussée', 'Étage', 'Cave', 'Grenier', '2e étage', 'Garage', 'Annexe'];

  function changerNiveau(id) {
    if (id === niv) return;
    niv = id; sel = null; attente = null; calib = null;
    finTrace();
    toutRendre();
    ajuster();
  }

  function ajouterNiveau() {
    const pris = new Set(doc.niveaux.map((n) => n.nom));
    const nom = NOMS_NIVEAUX.find((n) => !pris.has(n)) || `Niveau ${doc.niveaux.length + 1}`;
    const n = { id: 'n' + uid(), nom, fond: null };
    doc.niveaux.push(n);
    commit();
    changerNiveau(n.id);
    montrerOnglet('props');
    toast(`Niveau « ${nom} » ajouté : importez son plan ou tracez ses murs`);
  }

  function supprimerNiveau() {
    if (doc.niveaux.length < 2) return;
    const id = niv;
    const ids = new Set(itemsN(id).map((i) => i.id));
    doc.items = doc.items.filter((i) => i.niv !== id);
    doc.murs = doc.murs.filter((m) => m.niv !== id);
    doc.liens = doc.liens.filter((l) => !ids.has(l.a) && !ids.has(l.b));
    doc.niveaux = doc.niveaux.filter((n) => n.id !== id);
    niv = doc.niveaux[0].id;
    commit(); toutRendre(); ajuster();
    toast('Niveau supprimé (Ctrl+Z pour annuler)');
  }

  /* ---------- Plan de fond : import, opacité, déplacement, mise à l'échelle ---------- */

  function persisterImages() {
    const utiles = {};
    for (const n of doc.niveaux) if (n.fond && images[n.fond.img]) utiles[n.fond.img] = images[n.fond.img];
    try { localStorage.setItem(CLE_IMG, JSON.stringify(utiles)); }
    catch (e) { toast('Plan de fond trop lourd pour la sauvegarde automatique : pensez à « Enregistrer (.json) ».'); }
  }

  function chargerScript(src) {
    return new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => ko(new Error('script'));
      document.head.append(s);
    });
  }

  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';

  async function imageDepuisFichier(f, page) {
    const MAX = 2400;
    let cv;
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
      if (!window.pdfjsLib) await chargerScript(PDFJS + 'pdf.min.js');
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
      const pdf = await window.pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      const p = await pdf.getPage(Math.min(Math.max(1, page || 1), pdf.numPages));
      const v0 = p.getViewport({ scale: 1 });
      const vp = p.getViewport({ scale: MAX / Math.max(v0.width, v0.height) });
      cv = document.createElement('canvas');
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
      await p.render({ canvasContext: g, viewport: vp }).promise;
      if (pdf.numPages > 1) toast(`PDF de ${pdf.numPages} pages : page ${p.pageNumber} importée`);
    } else {
      const url = URL.createObjectURL(f);
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
      cv = document.createElement('canvas');
      cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
      const g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
    }
    return { src: cv.toDataURL('image/jpeg', 0.85), w: cv.width, h: cv.height };
  }

  async function importerFond(f) {
    if (!f) return;
    toast('Import du plan…');
    try {
      const page = +($('#f-page')?.value || 1);
      const { src, w, h } = await imageDepuisFichier(f, page);
      const id = 'img' + uid();
      images[id] = src;
      const b = bornes(niv, false);
      const larg = b ? Math.max(600, b.X - b.x) : 1500; // largeur provisoire, à corriger par la mise à l'échelle
      niveau().fond = { img: id, x: b ? b.x : 0, y: b ? b.y : 0, w: larg, h: larg * h / w, op: 0.5, verrou: false };
      commit(); persisterImages();
      rendreFond(); ajuster(); rendreProps();
      demarrerCalib();
    } catch (e) {
      toast(/script/.test(e.message) ? 'Lecture du PDF impossible (connexion requise la première fois).' : 'Fichier non reconnu : image (JPG, PNG) ou PDF attendu.');
    }
  }

  function demarrerCalib() {
    setOutil('calib');
    calib = [];
    aide();
  }

  function dessinerCalib() {
    if (!calib) { return; }
    const s = echelle();
    C.apercu.innerHTML = calib.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${6 * s}" fill="#ff7a1a"/>`).join('') +
      (calib.length === 2 ? `<line x1="${calib[0].x}" y1="${calib[0].y}" x2="${calib[1].x}" y2="${calib[1].y}" stroke="#ff7a1a" stroke-width="${2 * s}"/>` : '');
  }

  function appliquerCalib(metresReels) {
    const f = niveau().fond;
    if (!f || !calib || calib.length < 2 || !(metresReels > 0)) return;
    const [A, B] = calib;
    const d = Math.hypot(B.x - A.x, B.y - A.y);
    if (d < 1) return;
    const k = metresReels * 100 / d;
    f.x = A.x + (f.x - A.x) * k; f.y = A.y + (f.y - A.y) * k; f.w *= k; f.h *= k;
    calib = null;
    C.apercu.innerHTML = '';
    commit(); setOutil('select'); rendreFond(); ajuster(); rendreProps();
    toast('Plan mis à l\u2019échelle. Vous pouvez maintenant décalquer les murs.');
  }

  function blocNiveauEtFond() {
    const n = niveau(), f = n.fond;
    return `<h4>Niveau</h4>
      <div class="ligne"><input id="n-nom" class="champ-in" value="${esc(n.nom)}" aria-label="Nom du niveau">${doc.niveaux.length > 1 ? '<button class="btn danger" id="n-suppr">Supprimer</button>' : ''}</div>
      <p class="note">${itemsN().length} éléments et ${mursN().length} murs sur ce niveau. Page préc./suiv. pour changer de niveau. Tous les niveaux partagent le même tableau.</p>
      <h4>Plan de fond</h4>
      ${f ? `<label class="champ"><span>Opacité</span><input id="f-op" type="range" min="0.1" max="1" step="0.05" value="${f.op}"></label>
        <label class="coche"><input type="checkbox" id="f-verrou" ${f.verrou ? 'checked' : ''}> Verrouiller le fond (sinon, glissez-le pour l\u2019aligner)</label>
        <div class="ligne" style="margin-top:10px"><button class="btn plein" id="f-calib">Mettre à l\u2019échelle</button><button class="btn" id="f-masque">${f.op > 0 ? 'Masquer' : 'Afficher'}</button><button class="btn danger" id="f-suppr">Retirer</button></div>
        ${calib && calib.length === 2 ? `<div class="calib"><label class="champ"><span>Distance réelle entre les deux points (m)</span><input id="f-dist" type="number" min="0.1" step="0.01" placeholder="ex. 4,25"></label><button class="btn plein" id="f-appl">Appliquer</button></div>` : ''}`
        : `<p>Importez une photo ou un PDF du plan de ce niveau, puis décalquez les murs par-dessus.</p>`}
      <div class="ligne" style="margin-top:10px"><label class="btn ${f ? '' : 'plein'}">${f ? 'Remplacer le plan' : 'Importer un plan (photo ou PDF)'}<input type="file" id="f-fichier" accept="image/*,.pdf,application/pdf" hidden></label>
        <label class="pdfpage">Page PDF <input id="f-page" type="number" min="1" value="1"></label></div>`;
  }

  function lierNiveauEtFond() {
    const n = niveau(), f = n.fond;
    $('#n-nom')?.addEventListener('change', (e) => { n.nom = e.target.value.trim() || n.nom; commit(); rendreNiveaux(); rendrePanneaux(); });
    $('#n-suppr')?.addEventListener('click', supprimerNiveau);
    $('#f-fichier')?.addEventListener('change', (e) => { importerFond(e.target.files[0]); e.target.value = ''; });
    if (!f) return;
    $('#f-op').addEventListener('input', (e) => { f.op = +e.target.value; rendreFond(); });
    $('#f-op').addEventListener('change', () => commit());
    $('#f-verrou').addEventListener('change', (e) => { f.verrou = e.target.checked; commit(); rendreFond(); });
    $('#f-calib').addEventListener('click', demarrerCalib);
    $('#f-masque').addEventListener('click', () => { f.op = f.op > 0 ? 0 : 0.5; commit(); rendreFond(); rendreProps(); });
    $('#f-suppr').addEventListener('click', () => { n.fond = null; commit(); persisterImages(); rendreFond(); rendreProps(); });
    const dist = $('#f-dist');
    if (dist) {
      dist.focus();
      const go = () => appliquerCalib(parseFloat(String(dist.value).replace(',', '.')));
      $('#f-appl').addEventListener('click', go);
      dist.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    }
  }

  function optionsNiveau(val) {
    return doc.niveaux.map((n) => `<option value="${n.id}" ${n.id === val ? 'selected' : ''}>${esc(n.nom)}</option>`).join('');
  }

  /* ---------- Outils ---------- */

  const AIDES = {
    select: 'Cliquez un élément pour le modifier · glissez le fond pour vous déplacer · molette : zoom · R : tourner · Suppr : effacer',
    mur: 'Cliquez pour poser chaque angle du mur · recliquez au même point ou Échap pour terminer · Maj : angle libre',
    lien: 'Cliquez une commande (interrupteur…), puis le point qu\u2019elle commande',
    lien2: 'Cliquez maintenant l\u2019élément à relier · Échap pour annuler',
  };

  function aide() {
    let t = AIDES[outil] || '';
    if (outil === 'lien' && attente) t = AIDES.lien2;
    if (outil === 'calib') t = !calib || calib.length < 2 ? `Mise à l\u2019échelle : cliquez ${calib && calib.length ? 'le second' : 'le premier'} point d\u2019une distance connue sur le plan (une cote, une façade…)` : 'Saisissez la distance réelle dans le panneau Propriétés';
    if (outil === 'pose') {
      const S = SYMBOLES[poseType];
      t = `${S.nom} : cliquez sur le plan pour poser` + (S.mural || S.archi ? ' (il se cale sur le mur le plus proche · Alt : pose libre)' : '') + ' · Échap pour terminer';
      const c = circuit(doc.actif);
      if (c && accepte(c, poseType)) t += ` · circuit ${c.nom}`;
    }
    $('#aide').textContent = t;
  }

  function setOutil(o, type = null) {
    outil = o; poseType = type;
    trace = null; traceDebut = null; attente = null;
    C.apercu.innerHTML = '';
    document.querySelectorAll('[data-outil]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.outil === o)));
    document.querySelectorAll('.sym').forEach((b) => b.setAttribute('aria-pressed', String(o === 'pose' && b.dataset.type === type)));
    svg.classList.toggle('outil-mur', o === 'mur');
    svg.classList.toggle('outil-pose', o === 'pose');
    svg.classList.toggle('outil-lien', o === 'lien' || o === 'calib');
    if (o !== 'calib' && calib) { calib = null; }
    aide();
    rendreSel();
  }

  function accepte(c, type) {
    const T = TYPES_CIRCUIT[c.type];
    return !T.accepte || T.accepte.includes(SYMBOLES[type].kind);
  }

  function poser(type, p, libre) {
    const S = SYMBOLES[type];
    const it = { id: uid(), type, x: 0, y: 0, rot: 0, circuit: null, label: type === 'texte' ? 'Pièce' : '', niv };
    if (S.archi) it.w = type === 'porte' ? 80 : 120;
    const c = circuit(doc.actif);
    if (c && !SANS_CIRCUIT.includes(S.kind) && accepte(c, type)) it.circuit = c.id;
    placer(it, p, libre);
    doc.items.push(it);
    sel = { k: 'item', id: it.id };
    commit();
    rendreItems(); rendreSel(); rendrePanneaux();
    if (type === 'texte') { montrerOnglet('props'); setTimeout(() => { const f = $('#p-label'); f?.focus(); f?.select(); }, 0); }
  }

  function finTrace() {
    trace = null; traceDebut = null;
    C.apercu.innerHTML = '';
  }

  function clicMur(p, libre) {
    const q = pointMur(p, libre, trace);
    if (!trace) { trace = q; traceDebut = q; apercuMur(p, libre); return; }
    if (Math.hypot(q.x - trace.x, q.y - trace.y) < 5) { finTrace(); return; }
    doc.murs.push({ id: uid(), x1: trace.x, y1: trace.y, x2: q.x, y2: q.y, t: +$('#epaisseur').value, niv });
    commit();
    rendreMurs(); rendrePanneaux();
    if (traceDebut && Math.hypot(q.x - traceDebut.x, q.y - traceDebut.y) < 1) { finTrace(); return; }
    trace = q;
    apercuMur(p, libre);
  }

  function apercuMur(p, libre) {
    if (!trace) { C.apercu.innerHTML = ''; return; }
    const q = pointMur(p, libre, trace);
    const t = +$('#epaisseur').value;
    C.apercu.innerHTML = `<line class="apercu" x1="${trace.x}" y1="${trace.y}" x2="${q.x}" y2="${q.y}" stroke-width="${t}"/>` +
      cote(trace.x, trace.y, q.x, q.y, t / 2 + 18, 'apercu-cote');
  }

  function apercuPose(p, libre) {
    const fantome = { id: 'fantome', type: poseType, x: 0, y: 0, rot: 0, label: poseType === 'texte' ? 'Pièce' : '', niv };
    if (SYMBOLES[poseType].archi) fantome.w = poseType === 'porte' ? 80 : 120;
    placer(fantome, p, libre);
    C.apercu.innerHTML = `<g opacity=".45" style="pointer-events:none">${dessinItem(fantome, true).replace('data-k="item"', '')}</g>`;
  }

  function clicLien(cible) {
    if (!cible || cible.dataset.k !== 'item') { attente = null; aide(); rendreSel(); return; }
    const id = cible.dataset.id;
    if (SYMBOLES[item(id).type].archi) return;
    if (!attente) { attente = id; }
    else if (id !== attente) {
      const existe = doc.liens.some((l) => (l.a === attente && l.b === id) || (l.a === id && l.b === attente));
      if (!existe) { doc.liens.push({ id: uid(), a: attente, b: id }); commit(); rendreLiens(); rendrePanneaux(); }
      attente = null;
    }
    aide(); rendreSel();
  }

  /* ---------- Actions sur la sélection ---------- */

  function supprimer() {
    const o = trouverSel();
    if (!o) return;
    if (sel.k === 'item') {
      doc.items = doc.items.filter((i) => i.id !== o.id);
      doc.liens = doc.liens.filter((l) => l.a !== o.id && l.b !== o.id);
    } else if (sel.k === 'mur') doc.murs = doc.murs.filter((m) => m.id !== o.id);
    else doc.liens = doc.liens.filter((l) => l.id !== o.id);
    sel = null;
    commit(); toutRendre();
  }

  function tourner(d) {
    const o = trouverSel();
    if (!o || sel.k !== 'item') return;
    o.rot = normAngle((o.rot || 0) + d);
    commit(); rendreItems(); rendreSel(); rendrePanneaux();
  }

  function dupliquer() {
    const o = trouverSel();
    if (!o || sel.k !== 'item') return;
    const n = { ...o, id: uid(), x: o.x + 40, y: o.y + 40 };
    doc.items.push(n);
    sel = { k: 'item', id: n.id };
    commit(); rendreItems(); rendreSel(); rendrePanneaux();
  }

  function deplacer(dx, dy) {
    const o = trouverSel();
    if (!o) return;
    if (sel.k === 'item') { o.x += dx; o.y += dy; }
    else if (sel.k === 'mur') { const ctx = preparerMur(o, 'tout'); o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; appliquerMur(ctx); }
    else return;
    commit(); rendreMurs(); rendreItems(); rendreLiens(); rendreSel();
  }

  /* ---------- Panneaux ---------- */

  function montrerOnglet(n) {
    document.querySelectorAll('[data-onglet]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.onglet === n)));
    for (const v of ['props', 'circuits', 'tableau', 'nomen']) $('#v-' + v).hidden = v !== n;
  }

  function optionsCircuits(choisi, type) {
    const ok = doc.circuits.filter((c) => !type || accepte(c, type));
    const autres = doc.circuits.filter((c) => type && !accepte(c, type));
    const o = (c) => `<option value="${c.id}" ${c.id === choisi ? 'selected' : ''}>${esc(c.nom)} — ${esc(c.desc || TYPES_CIRCUIT[c.type].nom)}</option>`;
    return `<option value="">Aucun</option>` + ok.map(o).join('') +
      (autres.length ? `<optgroup label="Type de circuit non adapté">${autres.map(o).join('')}</optgroup>` : '');
  }

  function rendreProps() {
    const v = $('#v-props');
    const o = trouverSel();
    if (!o) {
      const n = doc.items.filter((i) => !['archi', 'texte'].includes(kind(i))).length;
      const L = doc.murs.reduce((s, m) => s + longueur(m), 0);
      v.innerHTML = `<h2>${esc(niveau().nom)}</h2>
        <p>${doc.niveaux.length > 1 ? 'Toute la maison : ' : ''}${doc.murs.length} murs (${metres(L)}) · ${n} équipements · ${doc.circuits.length} circuits · ${doc.liens.length} liaisons</p>
        ${blocNiveauEtFond()}
        <h4>Pour commencer</h4>
        <p>1. Tracez les murs avec l\u2019outil <b>Mur</b>, nommez les pièces avec <b>Texte / pièce</b>.<br>2. Ajoutez portes et fenêtres, puis les symboles de la palette.<br>3. Créez les circuits (A, B, C…) dans l\u2019onglet <b>Circuits</b> : le circuit actif est attribué aux nouveaux symboles.<br>4. Reliez les interrupteurs à leurs points avec <b>Liaison</b>.<br>5. Réglez l\u2019alimentation, la terre et les différentiels dans <b>Tableau</b>.<br>6. Ouvrez <b>Schéma unifilaire</b> : il est généré automatiquement.</p>
        <h4>Raccourcis</h4>
        <div class="kbd"><b>V / M / L</b><span>Sélection, mur, liaison</span><b>R</b><span>Tourner de 90° (Maj : sens inverse)</span><b>Suppr</b><span>Effacer la sélection</span><b>Ctrl+D</b><span>Dupliquer</span><b>Ctrl+Z / Ctrl+Y</b><span>Annuler / rétablir</span><b>Flèches</b><span>Décaler de 10 cm (Maj : 1 cm)</span><b>F</b><span>Ajuster la vue</span><b>Espace</b><span>Maintenir pour se déplacer</span><b>Alt</b><span>Poser sans se caler au mur</span><b>Page préc./suiv.</b><span>Changer de niveau</span></div>`;
      lierNiveauEtFond();
      return;
    }
    if (sel.k === 'mur') {
      v.innerHTML = `<h2>Mur</h2>
        <label class="champ"><span>Longueur (cm)</span><input id="p-long" type="number" min="1" step="1" value="${Math.round(longueur(o))}"></label>
        <label class="champ"><span>Épaisseur (cm)</span><input id="p-ep" type="number" min="1" max="80" step="1" value="${o.t}"></label>
        <p>Glissez les poignées orange pour déplacer les extrémités. Les symboles posés contre le mur et les murs raccordés suivent (Alt : déplacer le mur seul).</p>
        <div class="ligne"><button class="btn danger" id="p-suppr">Supprimer</button></div>`;
      $('#p-long').addEventListener('change', (e) => {
        const L = +e.target.value; const l0 = longueur(o);
        if (L > 0 && l0 > 0) { const ctx = preparerMur(o, 'fin'); o.x2 = Math.round(o.x1 + (o.x2 - o.x1) * L / l0); o.y2 = Math.round(o.y1 + (o.y2 - o.y1) * L / l0); appliquerMur(ctx); commit(); rendreMurs(); rendreItems(); rendreLiens(); rendreSel(); }
      });
      $('#p-ep').addEventListener('change', (e) => { const t = +e.target.value; if (t > 0) { const ctx = preparerMur(o, 'tout'); o.t = t; appliquerMur(ctx); commit(); rendreMurs(); rendreItems(); rendreLiens(); } });
      $('#p-suppr').addEventListener('click', supprimer);
      return;
    }
    if (sel.k === 'lien') {
      const a = item(o.a), b = item(o.b);
      v.innerHTML = `<h2>Liaison</h2><p>${esc(SYMBOLES[a?.type]?.nom || '?')} → ${esc(SYMBOLES[b?.type]?.nom || '?')}</p>
        <div class="ligne"><button class="btn danger" id="p-suppr">Supprimer</button></div>`;
      $('#p-suppr').addEventListener('click', supprimer);
      return;
    }
    const S = SYMBOLES[o.type];
    const avecCircuit = !S.archi && o.type !== 'texte';
    const code = numerotation(doc).codes.get(o.id);
    const loc = avecCircuit ? localDe(doc, o) : '';
    v.innerHTML = `<h2>${esc(S.nom)}</h2>
      ${code || loc ? `<p>${code ? `Repère <b>${esc(code)}</b>` : 'Sans circuit'}${loc ? ' · ' + esc(loc) : ''}</p>` : ''}
      <label class="champ"><span>${o.type === 'texte' ? 'Texte' : 'Repère / note'}</span><input id="p-label" value="${esc(o.label || '')}" placeholder="${o.type === 'texte' ? '' : 'ex. plan de travail, h = 110 cm'}"></label>
      ${avecCircuit ? `<label class="champ"><span>Circuit</span><select id="p-circuit">${optionsCircuits(o.circuit, o.type)}</select></label>` : ''}
      ${doc.niveaux.length > 1 ? `<label class="champ"><span>Niveau</span><select id="p-niv">${optionsNiveau(o.niv)}</select></label>` : ''}
      ${S.archi ? `<label class="champ"><span>Largeur (cm)</span><input id="p-w" type="number" min="20" max="600" step="5" value="${o.w || 80}"></label>` : ''}
      ${o.type === 'texte' ? `<label class="champ"><span>Taille du texte</span><input id="p-fs" type="number" min="8" max="120" step="2" value="${o.fs || 28}"></label>` : ''}
      <div class="ligne">
        <button class="btn" id="p-rg" title="Tourner à gauche">⟲ 90°</button>
        <button class="btn" id="p-rd" title="Tourner à droite">⟳ 90°</button>
        ${S.archi ? '<button class="btn" id="p-flip">Inverser</button>' : ''}
        <button class="btn" id="p-dup">Dupliquer</button>
        <button class="btn danger" id="p-suppr">Supprimer</button>
      </div>`;
    const lab = $('#p-label');
    lab.addEventListener('input', () => { o.label = lab.value; rendreItems(); rendreSel(); });
    lab.addEventListener('change', () => commit());
    $('#p-circuit')?.addEventListener('change', (e) => { o.circuit = e.target.value || null; commit(); rendreItems(); rendreLiens(); rendrePanneaux(); });
    $('#p-w')?.addEventListener('change', (e) => { o.w = Math.max(20, +e.target.value || 80); commit(); rendreItems(); rendreSel(); });
    $('#p-fs')?.addEventListener('change', (e) => { o.fs = Math.max(8, +e.target.value || 28); commit(); rendreItems(); rendreSel(); });
    $('#p-rg').addEventListener('click', () => tourner(-90));
    $('#p-rd').addEventListener('click', () => tourner(90));
    $('#p-flip')?.addEventListener('click', () => { o.flip = !o.flip; commit(); rendreItems(); });
    $('#p-dup').addEventListener('click', dupliquer);
    $('#p-niv')?.addEventListener('change', (e) => { o.niv = e.target.value; sel = null; commit(); toutRendre(); toast('Élément déplacé vers « ' + niveau(o.niv).nom + ' »'); });
    $('#p-suppr').addEventListener('click', supprimer);
  }

  /* ---------- Circuits (RGIE) ---------- */

  const opts = (liste, val, lab = (x) => x) => liste.map((x) => `<option value="${x}" ${String(x) === String(val) ? 'selected' : ''}>${esc(lab(x))}</option>`).join('');

  function alertes() {
    const r = verifierRGIE(doc, numerotation(doc));
    return (r.err.length || r.att.length ? '' : '<div class="alerte ok">Aucune anomalie détectée sur les règles contrôlées.</div>') +
      r.err.map((a) => `<div class="alerte err">${esc(a)}</div>`).join('') +
      r.att.map((a) => `<div class="alerte">${esc(a)}</div>`).join('') +
      r.info.map((a) => `<div class="alerte info">${esc(a)}</div>`).join('');
  }

  function rendreCircuits() {
    const v = $('#v-circuits');
    const num = numerotation(doc);
    const T = doc.tableau;
    const types = (val) => Object.entries(TYPES_CIRCUIT).map(([k, t]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${esc(t.nom)}</option>`).join('');
    const diffsOpt = (val) => `<option value="">— aucun —</option>` + T.diffs.map((d) => `<option value="${d.id}" ${d.id === val ? 'selected' : ''}>${esc(d.nom)} (${d.sens} mA)</option>`).join('');
    const tri = T.reseau !== '1N230';
    v.innerHTML = `<h2>Circuits</h2>
      ${alertes()}
      <p style="margin-top:12px">Cliquez une carte pour rendre le circuit <b>actif</b> : il est attribué aux symboles que vous posez. Chaque point reçoit un repère (A1, A2…) identique sur le plan et sur l\u2019unifilaire.</p>
      ${doc.circuits.map((c) => {
        const TC = TYPES_CIRCUIT[c.type];
        const n = points(doc, c, num);
        const max = TC.max;
        const pct = max ? Math.min(100, n / max * 100) : 0;
        const cmax = CALIBRE_MAX[c.section];
        return `<div class="circuit ${c.id === doc.actif ? 'actif' : ''}" data-c="${c.id}">
          <div class="tete"><span class="pastille" style="background:${c.couleur}"></span>
            <input data-f="nom" value="${esc(c.nom)}" aria-label="Lettre du circuit">
            <input data-f="desc" value="${esc(c.desc || '')}" placeholder="${esc(TC.nom)}" aria-label="Description">
            <button class="x" data-f="suppr" title="Supprimer le circuit" aria-label="Supprimer le circuit">×</button></div>
          <select data-f="type" aria-label="Type de circuit">${types(c.type)}</select>
          <div class="grille2">
            <label><span>Section</span><select data-f="section">${opts(SECTIONS, c.section, (x) => fmt(x) + ' mm²')}</select></label>
            <label><span>Disjoncteur</span><select data-f="calibre">${opts(CALIBRES, c.calibre, (x) => x + ' A')}</select></label>
            <label><span>Câble</span><select data-f="cable">${opts(CABLES, c.cable)}</select></label>
            <label><span>Différentiel</span><select data-f="diff">${diffsOpt(c.diff)}</select></label>
          </div>
          ${tri ? `<label class="coche"><input type="checkbox" data-f="tri" ${c.tri ? 'checked' : ''}> Circuit triphasé</label>` : ''}
          <div class="info"><span>${esc(cableDe(doc, c))} · ${polesDe(doc, c)} ${c.calibre} A${cmax && c.calibre > cmax ? ` <b class="rouge">(max ${cmax} A)</b>` : ''}</span><span>${max ? `${n} / ${max} points` : `${doc.items.filter((i) => i.circuit === c.id).length} éléments`}</span></div>
          ${max ? `<div class="jauge ${n > max ? 'trop' : ''}"><i style="width:${pct}%"></i></div>` : ''}
        </div>`;
      }).join('')}
      <div class="ligne"><select id="nv-type" class="btn" aria-label="Type du nouveau circuit">${types('prises')}</select><button class="btn plein" id="nv-circuit">Ajouter un circuit</button></div>
      <p class="note">Contrôles indicatifs d\u2019après le RGIE (Livre 1) : ils ne remplacent ni le texte officiel ni la visite de l\u2019organisme agréé.</p>`;

    v.querySelectorAll('.circuit').forEach((el) => {
      const c = circuit(el.dataset.c);
      el.addEventListener('click', (e) => {
        if (e.target.closest('input, select, button, label')) return;
        doc.actif = doc.actif === c.id ? null : c.id;
        commit(); rendreCircuits(); aide();
      });
      const on = (f, fn) => el.querySelector(`[data-f=${f}]`)?.addEventListener('change', (e) => { fn(e.target); commit(); rendreItems(); rendreLiens(); rendrePanneaux(); });
      on('nom', (t) => { const n = t.value.trim().toUpperCase(); if (n && !doc.circuits.some((x) => x !== c && x.nom === n)) c.nom = n; });
      on('desc', (t) => { c.desc = t.value; });
      on('type', (t) => { c.type = t.value; const TC = TYPES_CIRCUIT[c.type]; c.section = TC.section; c.calibre = TC.calibre; });
      on('section', (t) => { c.section = +t.value; const m = CALIBRE_MAX[c.section]; if (m && c.calibre > m) c.calibre = m; });
      on('calibre', (t) => { c.calibre = +t.value; });
      on('cable', (t) => { c.cable = t.value; });
      on('diff', (t) => { c.diff = t.value || null; });
      on('tri', (t) => { c.tri = t.checked; });
      el.querySelector('[data-f=suppr]').addEventListener('click', () => {
        doc.items.forEach((i) => { if (i.circuit === c.id) i.circuit = null; });
        doc.circuits = doc.circuits.filter((x) => x.id !== c.id);
        if (doc.actif === c.id) doc.actif = null;
        commit(); rendreItems(); rendreLiens(); rendrePanneaux();
      });
    });
    $('#nv-circuit').addEventListener('click', () => {
      const used = new Set(doc.circuits.map((c) => c.couleur));
      const c = nouveauCircuit(doc, $('#nv-type').value, COULEURS.find((x) => !used.has(x)) || COULEURS[doc.circuits.length % COULEURS.length]);
      // Rattache le nouveau circuit au premier différentiel 30 mA qui a de la place.
      const d = doc.tableau.diffs.find((x) => x.parent && +x.sens <= 30 && x.type !== 'B' && doc.circuits.filter((k) => k.diff === x.id).length < 8);
      c.diff = d ? d.id : (tete(doc)?.id || null);
      doc.circuits.push(c);
      doc.actif = c.id;
      commit(); rendrePanneaux(); aide();
    });
  }

  /* ---------- Tableau : alimentation, terre, différentiels, coordonnées ---------- */

  function rendreTableau() {
    const v = $('#v-tableau');
    const T = doc.tableau;
    const h = tete(doc);
    v.innerHTML = `<h2>Tableau</h2>
      <h4>Alimentation</h4>
      <label class="champ"><span>Réseau</span><select data-t="reseau">${Object.entries(RESEAUX).map(([k, r]) => `<option value="${k}" ${k === T.reseau ? 'selected' : ''}>${esc(r.nom)}</option>`).join('')}</select></label>
      <div class="grille2">
        <label class="champ"><span>Disjoncteur général (A)</span><select data-t="general">${opts([25, 32, 40, 50, 63, 80, 100], T.general)}</select></label>
        <label class="champ"><span>Compteur</span><input data-t="compteur" value="${esc(T.compteur || '')}"></label>
      </div>
      <h4>Prise de terre</h4>
      <div class="grille2">
        <label class="champ"><span>Résistance RE (Ω)</span><input data-t="re" type="number" min="0" step="0.1" value="${T.re ?? ''}"></label>
        <label class="champ"><span>Conducteur de terre</span><select data-t="terreSection">${opts([6, 10, 16, 25, 35], T.terreSection, (x) => x + ' mm² Cu')}</select></label>
      </div>
      <label class="champ"><span>Électrode</span><select data-t="electrode">${opts(['Boucle de terre', 'Piquet(s) de terre', 'Ruban de terre', 'Autre'], T.electrode)}</select></label>
      <p class="note">RE ≤ 30 Ω : 8 circuits au plus par différentiel 30 mA. RE > 30 Ω : au moins deux différentiels 30 mA et 16 socles au plus par différentiel.</p>

      <h4>Différentiels</h4>
      <div class="ligne" style="margin-bottom:10px"><button class="btn plein" id="t-auto">Répartir automatiquement</button><button class="btn" id="t-ajout">Ajouter un différentiel</button></div>
      ${T.diffs.map((d) => {
        const n = doc.circuits.filter((c) => c.diff === d.id);
        return `<div class="circuit" data-d="${d.id}">
          <div class="tete2"><input data-f="nom" value="${esc(d.nom)}" aria-label="Nom du différentiel"><button class="x" data-f="suppr" title="Supprimer" aria-label="Supprimer le différentiel">×</button></div>
          <div class="grille2">
            <label><span>Sensibilité</span><select data-f="sens">${opts([30, 100, 300, 500], d.sens, (x) => x + ' mA')}</select></label>
            <label><span>Type</span><select data-f="type">${opts(['A', 'F', 'B', 'A+6mA', 'AC'], d.type, (x) => x === 'A+6mA' ? 'A + détection 6 mA DC' : x === 'AC' ? 'AC (plus admis)' : 'Type ' + x)}</select></label>
            <label><span>Calibre</span><select data-f="calibre">${opts([25, 40, 63, 80, 100], d.calibre, (x) => x + ' A')}</select></label>
            <label><span>Position</span><select data-f="parent"><option value="" ${!d.parent ? 'selected' : ''}>Tête d\u2019installation</option>${h && h.id !== d.id ? `<option value="${h.id}" ${d.parent === h.id ? 'selected' : ''}>Sous le différentiel général</option>` : ''}</select></label>
          </div>
          <div class="info"><span>${!d.parent ? (T.diffs.some((x) => x.parent === d.id) ? 'En amont de : ' + T.diffs.filter((x) => x.parent === d.id).map((x) => esc(x.nom)).join(', ') : '') + (n.length ? ' · circuits ' + n.map((c) => esc(c.nom)).join(', ') : '') : n.length ? 'Circuits ' + n.map((c) => esc(c.nom)).join(', ') : 'Aucun circuit'}</span></div>
        </div>`;
      }).join('')}
      <p class="note">« Répartir automatiquement » remplace les différentiels : différentiel général 300 mA type A, puis des 30 mA type A (éclairage et prises répartis sur plusieurs), et un 30 mA type B propre à chaque borne VE. Ctrl+Z pour revenir en arrière.</p>

      <h4>Coordonnées (cartouche)</h4>
      <label class="champ"><span>Adresse de l\u2019installation</span><input data-t="adresse" value="${esc(T.adresse || '')}"></label>
      <label class="champ"><span>Propriétaire</span><input data-t="proprietaire" value="${esc(T.proprietaire || '')}"></label>
      <label class="champ"><span>Installateur (nom, adresse, téléphone)</span><input data-t="installateur" value="${esc(T.installateur || '')}"></label>`;

    v.querySelectorAll('[data-t]').forEach((el) => el.addEventListener('change', () => {
      const k = el.dataset.t;
      T[k] = ['general', 're', 'terreSection'].includes(k) ? (el.value === '' ? '' : +el.value) : el.value;
      commit(); rendrePanneaux();
    }));
    v.querySelectorAll('[data-d]').forEach((el) => {
      const d = T.diffs.find((x) => x.id === el.dataset.d);
      el.querySelectorAll('[data-f]').forEach((f) => f.addEventListener(f.tagName === 'BUTTON' ? 'click' : 'change', () => {
        const k = f.dataset.f;
        if (k === 'suppr') {
          T.diffs = T.diffs.filter((x) => x.id !== d.id);
          T.diffs.forEach((x) => { if (x.parent === d.id) x.parent = null; });
          doc.circuits.forEach((c) => { if (c.diff === d.id) c.diff = null; });
        } else if (k === 'parent') {
          d.parent = f.value || null;
          if (!d.parent) T.diffs.forEach((x) => { if (x !== d && !x.parent) x.parent = d.id; });
          T.diffs.forEach((x) => { if (x.parent && x.parent !== (tete(doc)?.id)) x.parent = tete(doc)?.id || null; });
        } else d[k] = ['sens', 'calibre'].includes(k) ? +f.value : f.value;
        commit(); rendrePanneaux();
      }));
    });
    $('#t-auto').addEventListener('click', () => { repartir(doc); commit(); rendrePanneaux(); toast('Différentiels répartis (Ctrl+Z pour annuler)'); });
    $('#t-ajout').addEventListener('click', () => {
      const h2 = tete(doc);
      T.diffs.push({ id: uid(), nom: h2 ? `Différentiel ${T.diffs.length}` : 'Différentiel général', sens: h2 ? 30 : 300, type: 'A', calibre: 40, parent: h2 ? h2.id : null });
      commit(); rendrePanneaux();
    });
  }

  /* ---------- Matériel ---------- */

  function lignesNomen() {
    const par = {};
    for (const i of doc.items) {
      const S = SYMBOLES[i.type];
      if (!S || i.type === 'texte') continue;
      (par[i.type] ||= { S, n: 0 }).n++;
    }
    return Object.entries(par).sort((a, b) => a[1].S.cat.localeCompare(b[1].S.cat) || a[1].S.nom.localeCompare(b[1].S.nom));
  }

  function protections() {
    const T = doc.tableau, R = RESEAUX[T.reseau] || RESEAUX['1N230'];
    const m = new Map();
    const add = (k) => m.set(k, (m.get(k) || 0) + 1);
    add(`Disjoncteur général ${R.poles} ${T.general} A`);
    for (const d of T.diffs) add(`Interrupteur différentiel ${R.poles} ${d.calibre} A ${d.sens} mA type ${d.type === 'A+6mA' ? 'A + 6 mA DC' : d.type}`);
    for (const c of doc.circuits) add(`Disjoncteur ${polesDe(doc, c)} ${c.calibre} A courbe C`);
    return [...m.entries()];
  }

  function rendreNomen() {
    const v = $('#v-nomen');
    const lignes = lignesNomen();
    const L = doc.murs.reduce((s, m) => s + longueur(m), 0);
    const cab = new Map();
    for (const c of doc.circuits) { const k = cableDe(doc, c); cab.set(k, [...(cab.get(k) || []), c.nom]); }
    v.innerHTML = `<h2>Matériel</h2>
      <h4>Tableau</h4>
      <table><thead><tr><th>Appareil</th><th class="n">Qté</th></tr></thead><tbody>
      ${protections().map(([k, n]) => `<tr><td>${esc(k)}</td><td class="n">${n}</td></tr>`).join('')}
      </tbody></table>
      <h4>Câbles</h4>
      <table><thead><tr><th>Câble</th><th>Circuits</th></tr></thead><tbody>
      ${[...cab.entries()].map(([k, l]) => `<tr><td>${esc(k)}</td><td>${l.map(esc).join(', ')}</td></tr>`).join('') || '<tr><td colspan="2">Aucun circuit.</td></tr>'}
      </tbody></table>
      <h4>Équipements posés</h4>
      <table><thead><tr><th>Équipement</th><th>Famille</th><th class="n">Qté</th></tr></thead><tbody>
      ${lignes.map(([, o]) => `<tr><td>${esc(o.S.nom)}</td><td>${esc(o.S.cat)}</td><td class="n">${o.n}</td></tr>`).join('') || '<tr><td colspan="3">Aucun équipement.</td></tr>'}
      </tbody></table>
      <p style="margin-top:12px">Murs : ${metres(L)} au total · ${doc.liens.length} liaison${doc.liens.length > 1 ? 's' : ''} commande → point.</p>
      <div class="ligne"><button class="btn" id="csv-copier">Copier (CSV)</button><button class="btn" id="csv-dl">Télécharger (CSV)</button></div>`;
    $('#csv-copier').addEventListener('click', () => copier(csv(), 'Liste copiée'));
    $('#csv-dl').addEventListener('click', () => telecharger(nomFichier('csv'), new Blob(['\ufeff' + csv()], { type: 'text/csv' })));
  }

  function csv() {
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const l = [['Tableau', 'Quantité'].map(q).join(';')];
    for (const [k, n] of protections()) l.push([k, n].map(q).join(';'));
    l.push('', ['Équipement', 'Famille', 'Quantité'].map(q).join(';'));
    for (const [, o] of lignesNomen()) l.push([o.S.nom, o.S.cat, o.n].map(q).join(';'));
    l.push('', ['Circuit', 'Description', 'Câble', 'Disjoncteur', 'Différentiel'].map(q).join(';'));
    for (const c of doc.circuits) { const d = diffDe(doc, c); l.push([c.nom, c.desc || TYPES_CIRCUIT[c.type].nom, cableDe(doc, c), `${polesDe(doc, c)} ${c.calibre} A`, d ? `${d.nom} ${d.sens} mA type ${d.type}` : ''].map(q).join(';')); }
    return l.join('\r\n');
  }

  /* ---------- Vue unifilaire ---------- */

  function rendreUni() {
    if (mode !== 'uni') return;
    const { w, h, texte } = schemaUnifilaire(doc, numerotation(doc));
    const box = $('#uni');
    box.innerHTML = texte;
    const s = box.querySelector('svg');
    s.setAttribute('width', Math.round(w * uniZoom));
    s.setAttribute('height', Math.round(h * uniZoom));
  }

  function setMode(m) {
    mode = m;
    document.body.classList.toggle('mode-uni', m === 'uni');
    document.body.classList.toggle('mode-devis', m === 'devis');
    document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    $('#uni').hidden = m !== 'uni';
    $('#devis').hidden = m !== 'devis';
    if (m !== 'plan') setOutil('select');
    if (m === 'uni') { rendreUni(); ajusterUni(); } else if (m === 'devis') formulaireDevis(); else appliquerVue();
  }

  function ajusterUni() {
    const box = $('#uni');
    const s = box.querySelector('svg');
    if (!s) return;
    const w = +s.getAttribute('viewBox').split(' ')[2];
    uniZoom = Math.min(1.4, Math.max(0.6, (box.clientWidth - 24) / w));
    rendreUni();
  }

  /* ---------- Demande de devis ---------- */

  function apercuDevis() {
    if (mode !== 'devis') return;
    $('#devis-apercu').innerHTML = htmlDevis(doc, numerotation(doc), protections(), lignesNomen());
  }

  function formulaireDevis() {
    const D = doc.devis, T = doc.tableau;
    const sel = (k, l) => `<select data-v="${k}">${opts(l, D[k])}</select>`;
    $('#devis-form').innerHTML = `<h2>Demande de devis</h2>
      <p>Complétez ces informations : le document se met à jour en dessous. Imprimez-le ou enregistrez-le en PDF, puis joignez le plan de position et le schéma unifilaire.</p>
      <div class="dv-form">
        <label class="champ"><span>Votre nom</span><input data-v="nom" value="${esc(D.nom)}" autocomplete="name"></label>
        <label class="champ"><span>Téléphone</span><input data-v="telephone" value="${esc(D.telephone)}" autocomplete="tel"></label>
        <label class="champ"><span>E-mail</span><input data-v="email" type="email" value="${esc(D.email)}" autocomplete="email"></label>
        <label class="champ"><span>Adresse du chantier</span><input data-a="adresse" value="${esc(T.adresse || '')}" autocomplete="street-address"></label>
        <label class="champ"><span>Travaux</span>${sel('travaux', ['Rénovation complète', 'Rénovation partielle', 'Construction neuve', 'Extension'])}</label>
        <label class="champ"><span>Prestation</span>${sel('fourniture', ['Fourniture et pose', 'Pose seule (matériel fourni)'])}</label>
        <label class="champ"><span>Occupation</span>${sel('occupe', ['Logement inoccupé pendant les travaux', 'Logement habité pendant les travaux'])}</label>
        <label class="champ"><span>Début souhaité</span><input data-v="debut" value="${esc(D.debut)}" placeholder="ex. mars 2027"></label>
        <label class="champ"><span>Réponse souhaitée avant le</span><input data-v="reponse" type="date" value="${esc(D.reponse)}"></label>
      </div>
      <fieldset class="dv-options"><legend>Prestations à chiffrer</legend>
        ${Object.entries(OPTIONS_DEVIS).map(([k, l]) => `<label class="coche"><input type="checkbox" data-o="${k}" ${D.options[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}
      </fieldset>
      <label class="champ"><span>Remarques (accès, type de murs, matériel souhaité…)</span><textarea data-v="notes" rows="3">${esc(D.notes)}</textarea></label>
      <div class="ligne">
        <button class="btn plein" id="dv-imprimer">Imprimer / PDF</button>
        <button class="btn" id="dv-copier">Copier le texte</button>
        <button class="btn" id="dv-plan">Plan de position (SVG)</button>
        <button class="btn" id="dv-uni">Schéma unifilaire (SVG)</button>
      </div>`;
    const f = $('#devis-form');
    f.querySelectorAll('[data-v]').forEach((el) => {
      el.addEventListener('input', () => { D[el.dataset.v] = el.value; apercuDevis(); });
      el.addEventListener('change', () => { D[el.dataset.v] = el.value; commit(); apercuDevis(); });
    });
    f.querySelector('[data-a]').addEventListener('change', (e) => { T.adresse = e.target.value; commit(); apercuDevis(); rendreTableau(); });
    f.querySelectorAll('[data-o]').forEach((el) => el.addEventListener('change', () => { D.options[el.dataset.o] = el.checked; commit(); apercuDevis(); }));
    $('#dv-imprimer').addEventListener('click', () => { try { window.print(); } catch (e) { toast('Impression indisponible ici.'); } });
    $('#dv-copier').addEventListener('click', () => copier($('#devis-doc').innerText, 'Demande de devis copiée'));
    $('#dv-plan').addEventListener('click', () => telecharger(nomFichier('plan.svg'), new Blob([svgExport().texte], { type: 'image/svg+xml' })));
    $('#dv-uni').addEventListener('click', () => telecharger(nomFichier('unifilaire.svg'), new Blob([schemaUnifilaire(doc, numerotation(doc)).texte], { type: 'image/svg+xml' })));
    apercuDevis();
  }

  function rendrePanneaux() { rendreProps(); rendreCircuits(); rendreTableau(); rendreNomen(); rendreUni(); apercuDevis(); aide(); }

  /* ---------- Fichiers et export ---------- */

  function nomFichier(ext) {
    return (doc.titre || 'plan').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_|_$/g, '') + '.' + ext;
  }

  function toast(t) {
    const el = $('#toast');
    el.textContent = t; el.classList.add('vu');
    clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('vu'), 2600);
  }

  function telecharger(nom, blob) {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = nom;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(`Téléchargement : ${nom}`);
    } catch (e) { toast('Téléchargement impossible ici : utilisez « Copier ».'); }
  }

  async function copier(texte, msg) {
    try { await navigator.clipboard.writeText(texte); toast(msg); }
    catch (e) { toast('Copie refusée par le navigateur.'); }
  }

  function svgExport() {
    // Tous les niveaux qui ont du contenu, l'un sous l'autre, chacun avec son titre.
    numCache = numerotation(doc);
    const pad = 70;
    const nivs = doc.niveaux.map((n) => ({ n, b: bornes(n.id, false) })).filter((o) => o.b);
    if (!nivs.length) nivs.push({ n: niveau(), b: { x: 0, y: 0, X: 1000, Y: 700 } });
    const titres = doc.niveaux.length > 1;
    const x = Math.min(...nivs.map((o) => o.b.x)) - pad, y = Math.min(...nivs.map((o) => o.b.y)) - pad;
    const w = Math.max(...nivs.map((o) => o.b.X - o.b.x)) + pad * 2;
    let yy = y, plans = '';
    for (const { n, b } of nivs) {
      const top = titres ? 60 : 0;
      const dx = x + pad - b.x, dy = yy + top + pad - b.y;
      if (titres) plans += `<text x="${x + 20}" y="${yy + 44}" class="titre">${esc(n.nom)}</text>`;
      plans += `<g transform="translate(${dx} ${dy})">${htmlMurs(n.id)}${coche('cotes') ? htmlCotes(n.id) : ''}${htmlLiens(n.id)}${htmlItems(n.id)}</g>`;
      yy += top + b.Y - b.y + pad * 2;
    }
    const hPlan = yy - y;
    const nCol = w < 1400 ? 2 : 3;
    const lignesLeg = Math.ceil(doc.circuits.length / nCol);
    const hCart = 110 + lignesLeg * 26;
    const h = hPlan + hCart;
    const date = new Date().toLocaleDateString('fr-FR');
    const colW = (w - 40) / nCol;
    const legende = doc.circuits.map((c, i) => {
      const T = TYPES_CIRCUIT[c.type];
      const lx = x + 20 + (i % nCol) * colW, ly = y + hPlan + 90 + Math.floor(i / nCol) * 26;
      return `<circle cx="${lx + 6}" cy="${ly}" r="6" fill="${c.couleur}"/><text x="${lx + 18}" y="${ly}" class="leg" dominant-baseline="central">${esc(c.nom)} — ${esc(c.desc || T.nom)} (${esc(cableDe(doc, c))}, ${c.calibre} A)</text>`;
    }).join('');
    const yc = y + hPlan;
    const cart = `<line x1="${x}" y1="${yc}" x2="${x + w}" y2="${yc}" stroke="#10223a" stroke-width="2"/>
      <text x="${x + 20}" y="${yc + 32}" class="titre">Plan de position — ${esc(doc.titre || '')}</text>
      <text x="${x + w - 20}" y="${yc + 32}" class="leg" text-anchor="end">${date} · eleCAD</text>
      <g transform="translate(${x + w - 120} ${yc + 46})"><rect width="50" height="8" fill="#10223a"/><rect x="50" width="50" height="8" fill="none" stroke="#10223a"/><text x="50" y="22" class="leg" text-anchor="middle">1 m</text></g>
      ${legende}`;
    const style = `<style>
      text{font-family:Inter,Arial,sans-serif}
      .mur{stroke:#10223a;stroke-linecap:square}.hit{stroke:transparent;fill:none}
      .cote{fill:#5a6b80;font:500 13px Inter,Arial,sans-serif}
      .lien{fill:none;stroke-width:1.8;stroke-dasharray:7 5}
      .rep{font:600 10px Inter,Arial,sans-serif}
      .titre{font:700 24px Outfit,Inter,Arial,sans-serif;fill:#10223a}.leg{font:500 13px Inter,Arial,sans-serif;fill:#10223a}
    </style>`;
    let corps = plans;
    corps = corps.replace(/var\(--ink\)/g, '#10223a').replace(/var\(--paper\)/g, '#ffffff').replace(/var\(--muted\)/g, '#5a6b80');
    return { w, h, texte: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${Math.round(w)}" height="${Math.round(h)}">${style}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/>${corps}${cart}</svg>` };
  }

  function vueExport() { return mode === 'uni' ? schemaUnifilaire(doc, numerotation(doc)) : svgExport(); }


  function exporterPNG() {
    const { w, h, texte } = vueExport();
    const k = Math.min(3, 3000 / Math.max(w, h)) * 1.5;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([texte], { type: 'image/svg+xml' }));
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      const g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => b ? telecharger(nomFichier(mode === 'uni' ? 'unifilaire.png' : 'png'), b) : toast('Export PNG impossible.'), 'image/png');
    };
    img.onerror = () => toast('Export PNG impossible.');
    img.src = url;
  }

  /* ---------- Palette ---------- */

  function construirePalette() {
    const cats = {};
    for (const [k, S] of Object.entries(SYMBOLES)) (cats[S.cat] ||= []).push([k, S]);
    $('#palette').innerHTML = Object.entries(cats).map(([cat, l]) => `<h3>${esc(cat)}</h3>` + l.map(([k, S]) => {
      const archi = S.archi;
      const vb = archi ? '-26 -40 52 52' : '-26 -26 52 52';
      const ic = S.icone ? S.icone() : S.draw({ w: 40, t: 10 });
      return `<button class="sym" data-type="${k}" draggable="true" aria-pressed="false" title="${esc(S.nom)}"><svg viewBox="${vb}" aria-hidden="true">${ic.replace(/var\(--paper\)/g, 'transparent')}</svg><span>${esc(S.nom)}</span></button>`;
    }).join('')).join('');
    document.querySelectorAll('.sym').forEach((b) => {
      b.addEventListener('click', () => (outil === 'pose' && poseType === b.dataset.type) ? setOutil('select') : setOutil('pose', b.dataset.type));
      b.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', b.dataset.type));
    });
  }

  /* ---------- Événements du plan ---------- */

  svg.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    const p = monde(e);
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
    if (e.button === 1 || espace) { drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: vue.x, vy: vue.y }; return; }
    const cible = e.target.closest('[data-k]');
    if (outil === 'mur') { clicMur(p, e.shiftKey); return; }
    if (outil === 'pose') { poser(poseType, p, e.altKey); return; }
    if (outil === 'lien') { clicLien(cible); return; }
    if (outil === 'calib') {
      if (!calib || calib.length >= 2) calib = [];
      calib.push({ x: p.x, y: p.y });
      dessinerCalib(); aide();
      if (calib.length === 2) { sel = null; montrerOnglet('props'); rendreProps(); }
      return;
    }
    if (cible?.dataset.k === 'fond') { const f = niveau().fond; drag = { mode: 'fond', dx: p.x - f.x, dy: p.y - f.y, moved: false }; return; }
    if (e.target.dataset.h && sel?.k === 'mur') { const h = e.target.dataset.h; drag = { mode: 'poignee', id: sel.id, h, moved: false, ctx: e.altKey ? null : preparerMur(mur(sel.id), h === '1' ? 'debut' : 'fin') }; return; }
    if (cible) {
      sel = { k: cible.dataset.k, id: cible.dataset.id };
      if (sel.k === 'item') { const it = item(sel.id); drag = { mode: 'item', id: it.id, dx: p.x - it.x, dy: p.y - it.y, moved: false }; }
      else if (sel.k === 'mur') { const m = mur(sel.id); drag = { mode: 'mur', id: m.id, p0: p, o: { ...m }, moved: false, ctx: e.altKey ? null : preparerMur(m, 'tout') }; }
      rendreSel(); rendreProps();
      return;
    }
    if (sel) { sel = null; rendreSel(); rendreProps(); }
    drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: vue.x, vy: vue.y };
  });

  svg.addEventListener('pointermove', (e) => {
    const p = monde(e);
    $('#etat').textContent = `x ${metres(p.x)} · y ${metres(p.y)}`;
    if (drag) {
      if (drag.mode === 'pan') {
        const s = echelle();
        vue.x = drag.vx - (e.clientX - drag.sx) * s;
        vue.y = drag.vy - (e.clientY - drag.sy) * s;
        svg.classList.add('glisse');
        appliquerVue();
      } else if (drag.mode === 'fond') {
        const f = niveau().fond;
        f.x = p.x - drag.dx; f.y = p.y - drag.dy;
        drag.moved = true;
        rendreFond();
      } else if (drag.mode === 'item') {
        const it = item(drag.id);
        placer(it, { x: p.x - drag.dx, y: p.y - drag.dy }, e.altKey);
        drag.moved = true;
        rendreItems(); rendreLiens(); rendreSel();
      } else if (drag.mode === 'mur') {
        const m = mur(drag.id);
        let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
        if (coche('aimant')) { dx = r10(dx); dy = r10(dy); }
        Object.assign(m, { x1: drag.o.x1 + dx, y1: drag.o.y1 + dy, x2: drag.o.x2 + dx, y2: drag.o.y2 + dy });
        if (drag.ctx) appliquerMur(drag.ctx);
        drag.moved = true;
        rendreMurs(); rendreItems(); rendreLiens(); rendreSel();
      } else if (drag.mode === 'poignee') {
        const m = mur(drag.id);
        const autre = drag.h === '1' ? { x: m.x2, y: m.y2 } : { x: m.x1, y: m.y1 };
        const q = pointMur(p, e.shiftKey, autre, m.id);
        if (drag.h === '1') { m.x1 = q.x; m.y1 = q.y; } else { m.x2 = q.x; m.y2 = q.y; }
        if (drag.ctx) appliquerMur(drag.ctx);
        drag.moved = true;
        rendreMurs(); rendreItems(); rendreLiens(); rendreSel();
      }
      return;
    }
    if (outil === 'mur') apercuMur(p, e.shiftKey);
    else if (outil === 'pose') apercuPose(p, e.altKey);
  });

  const finDrag = () => {
    if (drag && drag.moved) { commit(); rendrePanneaux(); }
    drag = null;
    svg.classList.remove('glisse');
  };
  svg.addEventListener('pointerup', finDrag);
  svg.addEventListener('pointercancel', finDrag);
  svg.addEventListener('pointerleave', () => { if (outil === 'pose') C.apercu.innerHTML = ''; });

  svg.addEventListener('dblclick', (e) => {
    if (outil !== 'select') return;
    const cible = e.target.closest('[data-k="item"]');
    if (cible) { montrerOnglet('props'); const f = $('#p-label'); f?.focus(); f?.select(); }
  });

  svg.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (trace) finTrace(); else if (outil !== 'select') setOutil('select');
  });

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = monde(e);
    zoomer(Math.pow(1.0015, e.deltaY * (e.deltaMode === 1 ? 30 : 1)), p.x, p.y);
  }, { passive: false });

  svg.addEventListener('dragover', (e) => e.preventDefault());
  svg.addEventListener('drop', (e) => {
    e.preventDefault();
    const t = e.dataTransfer.getData('text/plain');
    if (SYMBOLES[t]) poser(t, monde(e), e.altKey);
  });

  addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) { if (e.key === 'Escape') e.target.blur(); return; }
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    if (mode !== 'plan' && !mod) return;
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? refaire() : defaire(); }
    else if (mod && k === 'y') { e.preventDefault(); refaire(); }
    else if (mod && k === 'd') { e.preventDefault(); dupliquer(); }
    else if (mod) return;
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); supprimer(); }
    else if (k === 'escape') {
      if (trace) finTrace();
      else if (attente) { attente = null; aide(); rendreSel(); }
      else { setOutil('select'); sel = null; rendreSel(); rendreProps(); }
    }
    else if (k === 'r') tourner(e.shiftKey ? -90 : 90);
    else if (k === 'v') setOutil('select');
    else if (k === 'm') setOutil('mur');
    else if (k === 'l') setOutil('lien');
    else if (k === 'f') ajuster();
    else if (k === 'pageup' || k === 'pagedown') { const i = doc.niveaux.findIndex((n) => n.id === niv) + (k === 'pageup' ? 1 : -1); if (doc.niveaux[i]) changerNiveau(doc.niveaux[i].id); e.preventDefault(); }
    else if (k === '+' || k === '=') zoomer(1 / 1.25);
    else if (k === '-') zoomer(1.25);
    else if (k === ' ') { espace = true; e.preventDefault(); }
    else if (k.startsWith('arrow') && sel) {
      e.preventDefault();
      const d = e.shiftKey ? 1 : 10;
      deplacer(k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0, k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0);
    }
  });
  addEventListener('keyup', (e) => { if (e.key === ' ') espace = false; });

  /* ---------- Barre d'outils ---------- */

  document.querySelectorAll('[data-outil]').forEach((b) => b.addEventListener('click', () => setOutil(b.dataset.outil)));
  $('#niveaux').addEventListener('click', (e) => { const b = e.target.closest('[data-niv]'); if (!b) return; b.dataset.niv === '+' ? ajouterNiveau() : changerNiveau(b.dataset.niv); });
  document.querySelectorAll('[data-onglet]').forEach((b) => b.addEventListener('click', () => montrerOnglet(b.dataset.onglet)));
  $('#annuler').addEventListener('click', defaire);
  $('#retablir').addEventListener('click', refaire);
  const zoomUni = (f) => { uniZoom = Math.min(3, Math.max(0.2, uniZoom * f)); rendreUni(); };
  $('#ajuster').addEventListener('click', () => (mode === 'uni' ? ajusterUni() : mode === 'plan' ? ajuster() : null));
  $('#zoom-plus').addEventListener('click', () => (mode === 'uni' ? zoomUni(1.25) : zoomer(1 / 1.25)));
  $('#zoom-moins').addEventListener('click', () => (mode === 'uni' ? zoomUni(0.8) : zoomer(1.25)));
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  for (const id of ['cotes', 'reperes']) $('#' + id).addEventListener('change', () => { rendreCotes(); rendreItems(); });
  $('#titre').addEventListener('change', () => rendreUni());
  $('#titre').addEventListener('input', (e) => { doc.titre = e.target.value; });
  $('#titre').addEventListener('change', () => { commit(); rendreProps(); });

  const fermerMenu = () => $('.menu').removeAttribute('open');
  $('#nouveau').addEventListener('click', () => { fermerMenu(); charger(vide()); toast('Nouveau plan'); });
  $('#exemple').addEventListener('click', () => { fermerMenu(); charger(exemple()); });
  $('#enregistrer').addEventListener('click', () => { fermerMenu(); const imgs = {}; for (const n of doc.niveaux) if (n.fond && images[n.fond.img]) imgs[n.fond.img] = images[n.fond.img];
    telecharger(nomFichier('json'), new Blob([JSON.stringify({ ...doc, images: imgs }, null, 2)], { type: 'application/json' })); });
  $('#copier-json').addEventListener('click', () => { fermerMenu(); copier(JSON.stringify(doc), 'Plan copié dans le presse-papiers'); });
  $('#exp-svg').addEventListener('click', () => { fermerMenu(); telecharger(nomFichier(mode === 'uni' ? 'unifilaire.svg' : 'svg'), new Blob([vueExport().texte], { type: 'image/svg+xml' })); });
  $('#exp-png').addEventListener('click', () => { fermerMenu(); exporterPNG(); });
  $('#imprimer').addEventListener('click', () => { fermerMenu(); try { window.print(); } catch (e) { toast('Impression indisponible ici.'); } });
  $('#ouvrir').addEventListener('change', async (e) => {
    fermerMenu();
    const f = e.target.files[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.murs) || !Array.isArray(d.items)) throw new Error('format');
      charger(d); toast(`Plan « ${d.titre || f.name} » ouvert`);
    } catch (err) { toast('Fichier non reconnu (plan eleCAD .json attendu).'); }
    e.target.value = '';
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) fermerMenu(); });

  /* ---------- Démarrage ---------- */

  construirePalette();
  let initial = null;
  try { const s = localStorage.getItem(CLE); if (s) initial = JSON.parse(s); } catch (e) { /* rien */ }
  doc = preparer(Object.assign(vide(), initial || exemple()));
  niv = doc.niveaux[0].id;
  try { images = JSON.parse(localStorage.getItem(CLE_IMG) || '{}'); } catch (e) { images = {}; }
  commit();
  toutRendre();
  setOutil('select');
  new ResizeObserver(() => appliquerVue()).observe(svg);
  requestAnimationFrame(ajuster);
}
