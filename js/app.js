// eleCAD — éditeur de plans électriques (JavaScript sans dépendance).
// Unités du plan : centimètres. Les données vivent dans `doc` ; tout changement
// validé passe par commit() (historique + sauvegarde locale).
{
  const $ = (s) => document.querySelector(s);
  const svg = $('#plan');
  const C = {
    murs: $('#c-murs'), cotes: $('#c-cotes'), liens: $('#c-liens'),
    items: $('#c-items'), sel: $('#c-sel'), apercu: $('#c-apercu'),
  };
  const COULEURS = ['#e8452c', '#2f7dd1', '#2e9e5b', '#b04fc4', '#e08a00', '#0f9aa6', '#c2366f', '#6b7a1f', '#5560d8', '#8a5a2b', '#d65db1', '#3c8d93'];
  const CLE = 'elecad.plan.v1';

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

  const uid = () => Math.random().toString(36).slice(2, 9);
  const coche = (id) => $('#' + id).checked;
  const r10 = (v) => Math.round(v / 10) * 10;
  const kind = (it) => SYMBOLES[it.type]?.kind || 'divers';
  const item = (id) => doc.items.find((i) => i.id === id);
  const mur = (id) => doc.murs.find((m) => m.id === id);
  const circuit = (id) => doc.circuits.find((c) => c.id === id);
  const longueur = (m) => Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
  const metres = (cm) => (cm / 100).toFixed(2).replace('.', ',') + ' m';
  const echelle = () => vue.w / Math.max(1, svg.clientWidth);
  const normAngle = (a) => Math.round((((a % 360) + 540) % 360 - 180) * 10) / 10;

  /* ---------- Document, historique, sauvegarde ---------- */

  function vide() {
    return { titre: 'Mon plan', murs: [], items: [], liens: [], circuits: [], actif: null };
  }

  function exemple() {
    const d = vide();
    d.titre = 'Exemple — T2';
    const m = (x1, y1, x2, y2, t) => d.murs.push({ id: uid(), x1, y1, x2, y2, t });
    m(0, 0, 900, 0, 20); m(900, 0, 900, 600, 20); m(900, 600, 0, 600, 20); m(0, 600, 0, 0, 20);
    m(550, 0, 550, 600, 10); m(550, 350, 900, 350, 10);
    const c = (nom, type, desc) => { const o = { id: uid(), nom, type, desc, couleur: COULEURS[d.circuits.length % COULEURS.length] }; d.circuits.push(o); return o.id; };
    const ecl = c('C1', 'eclairage', 'Éclairage général');
    const pSej = c('C2', 'prises20', 'Prises séjour / cuisine');
    const pCh = c('C3', 'prises20', 'Prises chambre');
    const ll = c('C4', 'specialise', 'Lave-linge');
    const cui = c('C5', 'cuisson', 'Plaque de cuisson');
    const ch = c('C6', 'chauffage', 'Radiateurs');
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
    ids.i2 = it('simple', 575, 215, 90, ecl);
    ids.p2 = it('point', 725, 160, 0, ecl);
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
    it('radiateur', 725, 30, 180, ch);
    it('radiateur', 30, 470, 90, ch);
    it('daaf', 450, 470, 0, null);
    d.liens.push({ id: uid(), a: ids.i1, b: ids.p1 }, { id: uid(), a: ids.i2, b: ids.p2 }, { id: uid(), a: ids.i3, b: ids.p3 }, { id: uid(), a: ids.i3, b: ids.a3 });
    d.actif = ecl;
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
    doc = Object.assign(vide(), d);
    sel = null; attente = null; trace = null;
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

  function bornes() {
    const xs = [], ys = [];
    for (const m of doc.murs) { xs.push(m.x1, m.x2); ys.push(m.y1, m.y2); }
    for (const i of doc.items) { xs.push(i.x - 30, i.x + 30); ys.push(i.y - 30, i.y + 30); }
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

  function rendreMurs() {
    C.murs.innerHTML = doc.murs.map((m) =>
      `<g data-k="mur" data-id="${m.id}"><line class="mur" x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke-width="${m.t}"/>` +
      `<line class="hit" x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke-width="${Math.max(m.t, 24)}"/></g>`).join('');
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

  function rendreCotes() {
    C.cotes.innerHTML = coche('cotes') ? doc.murs.map((m) => cote(m.x1, m.y1, m.x2, m.y2, m.t / 2 + 14)).join('') : '';
  }

  function cheminLien(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    const cx = (a.x + b.x) / 2 - dy / L * L * 0.18, cy = (a.y + b.y) / 2 + dx / L * L * 0.18;
    return `M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}`;
  }

  function rendreLiens() {
    C.liens.innerHTML = doc.liens.map((l) => {
      const a = item(l.a), b = item(l.b);
      if (!a || !b) return '';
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
      const c = circuit(it.circuit);
      const parts = [coche('reperes') && c ? c.nom : '', it.label].filter(Boolean);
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

  function rendreItems() {
    // Les portes et fenêtres d'abord, pour qu'elles « percent » les murs sans masquer les symboles.
    const tri = [...doc.items].sort((a, b) => (SYMBOLES[b.type]?.archi ? 1 : 0) - (SYMBOLES[a.type]?.archi ? 1 : 0));
    C.items.innerHTML = tri.map((it) => dessinItem(it)).join('');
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
    rendreMurs(); rendreLiens(); rendreItems(); rendreSel();
    rendrePanneaux();
  }

  /* ---------- Aimantation ---------- */

  function extremite(p, saufId) {
    const seuil = 14 * echelle();
    let best = null, bd = seuil;
    for (const m of doc.murs) {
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
      for (const m of doc.murs) {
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
    svg.classList.toggle('outil-lien', o === 'lien');
    aide();
    rendreSel();
  }

  function accepte(c, type) {
    const T = TYPES_CIRCUIT[c.type];
    return !T.accepte || T.accepte.includes(SYMBOLES[type].kind);
  }

  function poser(type, p, libre) {
    const S = SYMBOLES[type];
    const it = { id: uid(), type, x: 0, y: 0, rot: 0, circuit: null, label: type === 'texte' ? 'Pièce' : '' };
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
    doc.murs.push({ id: uid(), x1: trace.x, y1: trace.y, x2: q.x, y2: q.y, t: +$('#epaisseur').value });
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
    const fantome = { id: 'fantome', type: poseType, x: 0, y: 0, rot: 0, label: poseType === 'texte' ? 'Pièce' : '' };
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
    else if (sel.k === 'mur') { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; }
    else return;
    commit(); rendreMurs(); rendreItems(); rendreLiens(); rendreSel();
  }

  /* ---------- Panneaux ---------- */

  function montrerOnglet(n) {
    document.querySelectorAll('[data-onglet]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.onglet === n)));
    for (const v of ['props', 'circuits', 'nomen']) $('#v-' + v).hidden = v !== n;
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
      v.innerHTML = `<h2>${esc(doc.titre || 'Plan')}</h2>
        <p>${doc.murs.length} murs (${metres(L)}) · ${n} équipements · ${doc.circuits.length} circuits · ${doc.liens.length} liaisons</p>
        <h4>Pour commencer</h4>
        <p>1. Tracez les murs avec l\u2019outil <b>Mur</b>.<br>2. Ajoutez portes et fenêtres, puis les symboles de la palette.<br>3. Créez les circuits dans l\u2019onglet <b>Circuits</b> : le circuit actif est attribué aux nouveaux symboles.<br>4. Reliez les interrupteurs à leurs points avec <b>Liaison</b>.</p>
        <h4>Raccourcis</h4>
        <div class="kbd"><b>V / M / L</b><span>Sélection, mur, liaison</span><b>R</b><span>Tourner de 90° (Maj : sens inverse)</span><b>Suppr</b><span>Effacer la sélection</span><b>Ctrl+D</b><span>Dupliquer</span><b>Ctrl+Z / Ctrl+Y</b><span>Annuler / rétablir</span><b>Flèches</b><span>Décaler de 10 cm (Maj : 1 cm)</span><b>F</b><span>Ajuster la vue</span><b>Espace</b><span>Maintenir pour se déplacer</span><b>Alt</b><span>Poser sans se caler au mur</span></div>`;
      return;
    }
    if (sel.k === 'mur') {
      v.innerHTML = `<h2>Mur</h2>
        <label class="champ"><span>Longueur (cm)</span><input id="p-long" type="number" min="1" step="1" value="${Math.round(longueur(o))}"></label>
        <label class="champ"><span>Épaisseur (cm)</span><input id="p-ep" type="number" min="1" max="80" step="1" value="${o.t}"></label>
        <p>Glissez les poignées orange pour déplacer les extrémités.</p>
        <div class="ligne"><button class="btn danger" id="p-suppr">Supprimer</button></div>`;
      $('#p-long').addEventListener('change', (e) => {
        const L = +e.target.value; const l0 = longueur(o);
        if (L > 0 && l0 > 0) { o.x2 = Math.round(o.x1 + (o.x2 - o.x1) * L / l0); o.y2 = Math.round(o.y1 + (o.y2 - o.y1) * L / l0); commit(); rendreMurs(); rendreSel(); }
      });
      $('#p-ep').addEventListener('change', (e) => { const t = +e.target.value; if (t > 0) { o.t = t; commit(); rendreMurs(); } });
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
    v.innerHTML = `<h2>${esc(S.nom)}</h2>
      <label class="champ"><span>${o.type === 'texte' ? 'Texte' : 'Repère / note'}</span><input id="p-label" value="${esc(o.label || '')}" placeholder="${o.type === 'texte' ? '' : 'ex. plan de travail, h = 110 cm'}"></label>
      ${avecCircuit ? `<label class="champ"><span>Circuit</span><select id="p-circuit">${optionsCircuits(o.circuit, o.type)}</select></label>` : ''}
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
    $('#p-circuit')?.addEventListener('change', (e) => { o.circuit = e.target.value || null; commit(); rendreItems(); rendreLiens(); rendreCircuits(); rendreNomen(); });
    $('#p-w')?.addEventListener('change', (e) => { o.w = Math.max(20, +e.target.value || 80); commit(); rendreItems(); rendreSel(); });
    $('#p-fs')?.addEventListener('change', (e) => { o.fs = Math.max(8, +e.target.value || 28); commit(); rendreItems(); rendreSel(); });
    $('#p-rg').addEventListener('click', () => tourner(-90));
    $('#p-rd').addEventListener('click', () => tourner(90));
    $('#p-flip')?.addEventListener('click', () => { o.flip = !o.flip; commit(); rendreItems(); });
    $('#p-dup').addEventListener('click', dupliquer);
    $('#p-suppr').addEventListener('click', supprimer);
  }

  function compte(c) {
    const T = TYPES_CIRCUIT[c.type];
    const its = doc.items.filter((i) => i.circuit === c.id);
    const n = T.compte ? its.filter((i) => T.compte.includes(kind(i))).length : its.length;
    return { its, n, T };
  }

  function verifications() {
    const out = [];
    for (const c of doc.circuits) {
      const { its, n, T } = compte(c);
      if (T.max != null && n > T.max) out.push(`<b>${esc(c.nom)}</b> (${T.nom}) : ${n} points pour ${T.max} au maximum.`);
      const mauvais = T.accepte ? its.filter((i) => !T.accepte.includes(kind(i))) : [];
      if (mauvais.length) out.push(`<b>${esc(c.nom)}</b> : ${[...new Set(mauvais.map((i) => SYMBOLES[i.type].nom))].map(esc).join(', ')} sur un circuit ${T.nom.toLowerCase()}.`);
    }
    const sans = doc.items.filter((i) => !i.circuit && !SANS_CIRCUIT.includes(kind(i)));
    if (sans.length) out.push(`${sans.length} équipement${sans.length > 1 ? 's' : ''} sans circuit : ${[...new Set(sans.map((i) => SYMBOLES[i.type].nom))].map(esc).join(', ')}.`);
    const cmd = doc.items.filter((i) => ['simple', 'vaetvient', 'double', 'poussoir', 'detecteur'].includes(i.type) && !doc.liens.some((l) => l.a === i.id || l.b === i.id));
    if (cmd.length) out.push(`${cmd.length} commande${cmd.length > 1 ? 's' : ''} reliée${cmd.length > 1 ? 's' : ''} à aucun point (outil Liaison).`);
    if (doc.items.some((i) => !['archi', 'texte'].includes(kind(i))) && !doc.items.some((i) => i.type === 'tableau')) out.push('Aucun tableau électrique posé.');
    return out;
  }

  function rendreCircuits() {
    const v = $('#v-circuits');
    const al = verifications();
    const types = Object.entries(TYPES_CIRCUIT).map(([k, T]) => `<option value="${k}">${T.nom} — ${T.section}, ${T.protection}</option>`).join('');
    v.innerHTML = `<h2>Circuits</h2>
      ${al.length ? al.map((a) => `<div class="alerte">${a}</div>`).join('') : '<div class="alerte ok">Aucune anomalie détectée sur les règles contrôlées.</div>'}
      <p style="margin-top:12px">Cliquez une carte pour rendre le circuit <b>actif</b> : il sera attribué aux symboles que vous posez.</p>
      ${doc.circuits.map((c) => {
        const { n, T } = compte(c);
        const pct = T.max ? Math.min(100, n / T.max * 100) : Math.min(100, n * 10);
        return `<div class="circuit ${c.id === doc.actif ? 'actif' : ''}" data-c="${c.id}">
          <div class="tete"><span class="pastille" style="background:${c.couleur}"></span>
            <input data-f="nom" value="${esc(c.nom)}" aria-label="Repère du circuit">
            <input data-f="desc" value="${esc(c.desc || '')}" placeholder="${esc(T.nom)}" aria-label="Description">
            <button class="x" data-f="suppr" title="Supprimer le circuit" aria-label="Supprimer le circuit">×</button></div>
          <select data-f="type" aria-label="Type de circuit">${types.replace(`value="${c.type}"`, `value="${c.type}" selected`)}</select>
          <div class="info"><span>${T.section} · disjoncteur ${T.protection}</span><span>${n}${T.max != null ? ' / ' + T.max : ''} point${n > 1 ? 's' : ''}</span></div>
          <div class="jauge ${T.max != null && n > T.max ? 'trop' : ''}"><i style="width:${pct}%"></i></div>
        </div>`;
      }).join('')}
      <div class="ligne"><select id="nv-type" class="btn" aria-label="Type du nouveau circuit">${types}</select><button class="btn plein" id="nv-circuit">Ajouter un circuit</button></div>
      <p style="margin-top:14px;font-size:12px">Contrôles indicatifs (nombre de points, sections et calibres usuels du logement selon la NF C 15-100). Ils ne remplacent ni la norme ni l\u2019avis d\u2019un électricien.</p>`;

    v.querySelectorAll('.circuit').forEach((el) => {
      const c = circuit(el.dataset.c);
      el.addEventListener('click', (e) => {
        if (e.target.closest('input, select, button')) return;
        doc.actif = doc.actif === c.id ? null : c.id;
        commit(); rendreCircuits(); aide();
      });
      el.querySelector('[data-f=nom]').addEventListener('change', (e) => { c.nom = e.target.value.trim() || c.nom; commit(); rendreItems(); rendrePanneaux(); });
      el.querySelector('[data-f=desc]').addEventListener('change', (e) => { c.desc = e.target.value; commit(); rendreNomen(); rendreProps(); });
      el.querySelector('[data-f=type]').addEventListener('change', (e) => { c.type = e.target.value; commit(); rendrePanneaux(); });
      el.querySelector('[data-f=suppr]').addEventListener('click', () => {
        doc.items.forEach((i) => { if (i.circuit === c.id) i.circuit = null; });
        doc.circuits = doc.circuits.filter((x) => x.id !== c.id);
        if (doc.actif === c.id) doc.actif = null;
        commit(); rendreItems(); rendreLiens(); rendrePanneaux();
      });
    });
    $('#nv-circuit').addEventListener('click', () => {
      const type = $('#nv-type').value;
      let k = doc.circuits.length + 1;
      while (doc.circuits.some((c) => c.nom === 'C' + k)) k++;
      const used = new Set(doc.circuits.map((c) => c.couleur));
      const couleur = COULEURS.find((x) => !used.has(x)) || COULEURS[k % COULEURS.length];
      const c = { id: uid(), nom: 'C' + k, type, desc: '', couleur };
      doc.circuits.push(c);
      doc.actif = c.id;
      commit(); rendrePanneaux(); aide();
    });
  }

  function lignesNomen() {
    const par = {};
    for (const i of doc.items) {
      const S = SYMBOLES[i.type];
      if (!S || i.type === 'texte') continue;
      (par[i.type] ||= { S, n: 0 }).n++;
    }
    return Object.entries(par).sort((a, b) => a[1].S.cat.localeCompare(b[1].S.cat) || a[1].S.nom.localeCompare(b[1].S.nom));
  }

  function rendreNomen() {
    const v = $('#v-nomen');
    const lignes = lignesNomen();
    const L = doc.murs.reduce((s, m) => s + longueur(m), 0);
    v.innerHTML = `<h2>Nomenclature</h2>
      <table><thead><tr><th>Équipement</th><th>Famille</th><th class="n">Qté</th></tr></thead><tbody>
      ${lignes.map(([, o]) => `<tr><td>${esc(o.S.nom)}</td><td>${esc(o.S.cat)}</td><td class="n">${o.n}</td></tr>`).join('') || '<tr><td colspan="3">Aucun équipement.</td></tr>'}
      </tbody></table>
      <h4>Tableau de répartition</h4>
      <table><thead><tr><th>Circuit</th><th>Section</th><th>Protection</th><th class="n">Points</th></tr></thead><tbody>
      ${doc.circuits.map((c) => { const { n, T } = compte(c); return `<tr><td><span class="pastille" style="display:inline-block;vertical-align:-2px;width:10px;height:10px;background:${c.couleur}"></span> ${esc(c.nom)} — ${esc(c.desc || T.nom)}</td><td>${T.section}</td><td>${T.protection}</td><td class="n">${n}</td></tr>`; }).join('') || '<tr><td colspan="4">Aucun circuit.</td></tr>'}
      </tbody></table>
      <p style="margin-top:12px">Murs : ${metres(L)} au total · ${doc.liens.length} liaison${doc.liens.length > 1 ? 's' : ''} commande → point.</p>
      <div class="ligne"><button class="btn" id="csv-copier">Copier (CSV)</button><button class="btn" id="csv-dl">Télécharger (CSV)</button></div>`;
    $('#csv-copier').addEventListener('click', () => copier(csv(), 'Nomenclature copiée'));
    $('#csv-dl').addEventListener('click', () => telecharger(nomFichier('csv'), new Blob(['\ufeff' + csv()], { type: 'text/csv' })));
  }

  function csv() {
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const l = [['Équipement', 'Famille', 'Quantité'].map(q).join(';')];
    for (const [, o] of lignesNomen()) l.push([o.S.nom, o.S.cat, o.n].map(q).join(';'));
    l.push('', ['Circuit', 'Description', 'Section', 'Protection', 'Points'].map(q).join(';'));
    for (const c of doc.circuits) { const { n, T } = compte(c); l.push([c.nom, c.desc || T.nom, T.section, T.protection, n].map(q).join(';')); }
    return l.join('\r\n');
  }

  function rendrePanneaux() { rendreProps(); rendreCircuits(); rendreNomen(); aide(); }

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
    const b = bornes() || { x: 0, y: 0, X: 1000, Y: 700 };
    const pad = 70;
    const x = b.x - pad, y = b.y - pad, w = b.X - b.x + pad * 2;
    const hPlan = b.Y - b.y + pad * 2;
    const nCol = w < 1400 ? 2 : 3;
    const lignesLeg = Math.ceil(doc.circuits.length / nCol);
    const hCart = 110 + lignesLeg * 26;
    const h = hPlan + hCart;
    const date = new Date().toLocaleDateString('fr-FR');
    const colW = (w - 40) / nCol;
    const legende = doc.circuits.map((c, i) => {
      const T = TYPES_CIRCUIT[c.type];
      const lx = x + 20 + (i % nCol) * colW, ly = y + hPlan + 90 + Math.floor(i / nCol) * 26;
      const cal = T.section === T.protection ? T.section : `${T.section}, ${T.protection}`;
      return `<circle cx="${lx + 6}" cy="${ly}" r="6" fill="${c.couleur}"/><text x="${lx + 18}" y="${ly}" class="leg" dominant-baseline="central">${esc(c.nom)} — ${esc(c.desc || T.nom)} (${cal})</text>`;
    }).join('');
    const yc = y + hPlan;
    const cart = `<line x1="${x}" y1="${yc}" x2="${x + w}" y2="${yc}" stroke="#10223a" stroke-width="2"/>
      <text x="${x + 20}" y="${yc + 32}" class="titre">${esc(doc.titre || 'Plan électrique')}</text>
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
    let corps = C.murs.innerHTML + (coche('cotes') ? C.cotes.innerHTML : '') + C.liens.innerHTML + C.items.innerHTML;
    corps = corps.replace(/var\(--ink\)/g, '#10223a').replace(/var\(--paper\)/g, '#ffffff').replace(/var\(--muted\)/g, '#5a6b80');
    return { w, h, texte: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${Math.round(w)}" height="${Math.round(h)}">${style}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/>${corps}${cart}</svg>` };
  }

  function exporterPNG() {
    const { w, h, texte } = svgExport();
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
      cv.toBlob((b) => b ? telecharger(nomFichier('png'), b) : toast('Export PNG impossible.'), 'image/png');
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
    if (e.target.dataset.h && sel?.k === 'mur') { drag = { mode: 'poignee', id: sel.id, h: e.target.dataset.h, moved: false }; return; }
    if (cible) {
      sel = { k: cible.dataset.k, id: cible.dataset.id };
      if (sel.k === 'item') { const it = item(sel.id); drag = { mode: 'item', id: it.id, dx: p.x - it.x, dy: p.y - it.y, moved: false }; }
      else if (sel.k === 'mur') { const m = mur(sel.id); drag = { mode: 'mur', id: m.id, p0: p, o: { ...m }, moved: false }; }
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
        drag.moved = true;
        rendreMurs(); rendreSel();
      } else if (drag.mode === 'poignee') {
        const m = mur(drag.id);
        const autre = drag.h === '1' ? { x: m.x2, y: m.y2 } : { x: m.x1, y: m.y1 };
        const q = pointMur(p, e.shiftKey, autre, m.id);
        if (drag.h === '1') { m.x1 = q.x; m.y1 = q.y; } else { m.x2 = q.x; m.y2 = q.y; }
        drag.moved = true;
        rendreMurs(); rendreSel();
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
  document.querySelectorAll('[data-onglet]').forEach((b) => b.addEventListener('click', () => montrerOnglet(b.dataset.onglet)));
  $('#annuler').addEventListener('click', defaire);
  $('#retablir').addEventListener('click', refaire);
  $('#ajuster').addEventListener('click', ajuster);
  $('#zoom-plus').addEventListener('click', () => zoomer(1 / 1.25));
  $('#zoom-moins').addEventListener('click', () => zoomer(1.25));
  for (const id of ['cotes', 'reperes']) $('#' + id).addEventListener('change', () => { rendreCotes(); rendreItems(); });
  $('#titre').addEventListener('input', (e) => { doc.titre = e.target.value; });
  $('#titre').addEventListener('change', () => { commit(); rendreProps(); });

  const fermerMenu = () => $('.menu').removeAttribute('open');
  $('#nouveau').addEventListener('click', () => { fermerMenu(); charger(vide()); toast('Nouveau plan'); });
  $('#exemple').addEventListener('click', () => { fermerMenu(); charger(exemple()); });
  $('#enregistrer').addEventListener('click', () => { fermerMenu(); telecharger(nomFichier('json'), new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' })); });
  $('#copier-json').addEventListener('click', () => { fermerMenu(); copier(JSON.stringify(doc), 'Plan copié dans le presse-papiers'); });
  $('#exp-svg').addEventListener('click', () => { fermerMenu(); telecharger(nomFichier('svg'), new Blob([svgExport().texte], { type: 'image/svg+xml' })); });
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
  doc = Object.assign(vide(), initial || exemple());
  commit();
  toutRendre();
  setOutil('select');
  new ResizeObserver(() => appliquerVue()).observe(svg);
  requestAnimationFrame(ajuster);
}
