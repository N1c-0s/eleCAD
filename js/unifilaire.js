// eleCAD — génération du schéma unifilaire (RGIE) à partir des circuits et du tableau.
// Renvoie un SVG autonome (couleurs explicites), affichable, exportable et imprimable.

function schemaUnifilaire(doc, num) {
  const INK = '#10223a', MUT = '#5a6b80', ROUGE = '#e8452c', SKY = '#4fb3e8';
  const T = doc.tableau;
  const R = RESEAUX[T.reseau] || RESEAUX['1N230'];
  const P = [];
  const ln = (x1, y1, x2, y2, extra = '') => P.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="1.6" ${extra}/>`);
  const tx = (x, y, t, o = {}) => P.push(`<text x="${x}" y="${y}" font-size="${o.s || 12}" fill="${o.c || INK}" font-weight="${o.w || 400}" text-anchor="${o.a || 'start'}" dominant-baseline="${o.b || 'auto'}">${esc(t)}</text>`);

  // Contact ouvert vertical de y à y+46 ; disjoncteur = croix au contact fixe ; différentiel = tore + IΔn.
  const contact = (x, y) => `<path d="M${x},${y} V${y + 14} M${x},${y + 34} L${x - 11},${y + 15} M${x},${y + 34} V${y + 46}" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`;
  const disj = (x, y) => P.push(contact(x, y) + `<path d="M${x - 4},${y + 10} L${x + 4},${y + 18} M${x + 4},${y + 10} L${x - 4},${y + 18}" stroke="${INK}" stroke-width="1.8"/>`);
  const diff = (x, y) => P.push(contact(x, y) + `<ellipse cx="${x - 3}" cy="${y + 25}" rx="14" ry="4.5" fill="none" stroke="${INK}" stroke-width="1.5"/><text x="${x - 30}" y="${y + 29}" font-size="11" text-anchor="end" fill="${INK}" font-weight="600">IΔn</text>`);

  const ROW = 66, PAS = 50;
  const largeurRangee = (r) => 70 + r.length * PAS + Math.min(30, texteRangee(r).length) * 6.4;
  const texteRangee = (r) => {
    const loc = [...new Set(r.map((i) => localDe(doc, i)).filter(Boolean))];
    const lab = r.map((i) => i.label).filter(Boolean);
    return [...loc, ...lab].join(' · ');
  };
  const largeur = (c) => Math.max(180, ...(num.rangees.get(c.id) || []).map(largeurRangee));

  // Groupes : un par différentiel sous la tête, puis les circuits directement sous la tête, puis les orphelins.
  const head = tete(doc);
  const groupes = [];
  for (const d of T.diffs.filter((x) => head && x.parent === head.id)) groupes.push({ diff: d, circuits: doc.circuits.filter((c) => c.diff === d.id) });
  if (head) { const dir = doc.circuits.filter((c) => c.diff === head.id); if (dir.length) groupes.push({ diff: null, circuits: dir }); }
  const orph = doc.circuits.filter((c) => !T.diffs.some((d) => d.id === c.diff) || (T.diffs.find((d) => d.id === c.diff)?.parent && T.diffs.find((d) => d.id === c.diff)?.parent !== head?.id));
  if (orph.length) groupes.push({ diff: null, orphelin: true, circuits: orph });

  const LM = 270, X0 = 96, BUS = 310, SUB = 420, BRK = 450, DESC = 524, ROW0 = 610;
  let x = LM, bas = ROW0;
  const corps = [];
  const P0 = P.length;

  for (const g of groupes) {
    const cols = g.circuits.map((c) => ({ c, w: largeur(c) }));
    const gw = Math.max(cols.reduce((s, k) => s + k.w, 0), 200);
    const dx = x + 34;
    if (g.diff) {
      const d = g.diff;
      ln(dx, BUS, dx, 340);
      diff(dx, 340);
      tx(dx + 16, 352, d.nom, { w: 600 });
      tx(dx + 16, 368, `${d.sens} mA · type ${d.type === 'A+6mA' ? 'A + détection 6 mA DC' : d.type}`);
      tx(dx + 16, 384, `${d.calibre} A · ${R.poles}`, { c: MUT });
      ln(dx, 386, dx, SUB);
      if (cols.length > 1) ln(dx, SUB, x + gw - cols[cols.length - 1].w + 34, SUB);
      if (!cols.length) tx(dx + 16, SUB + 4, 'aucun circuit', { c: MUT });
    } else if (g.orphelin) {
      tx(x + 10, BUS + 26, 'Circuits sans différentiel', { c: ROUGE, w: 600 });
    } else {
      tx(x + 10, BUS + 26, 'Directement sous le différentiel de tête', { c: MUT });
    }
    let cx = x;
    for (const { c, w } of cols) {
      const lx = cx + 34;
      const top = g.diff ? SUB : BUS;
      ln(lx, top, lx, BRK, g.orphelin ? `stroke-dasharray="5 4"` : '');
      disj(lx, BRK);
      tx(lx + 16, BRK + 16, c.nom, { s: 20, w: 700, c: c.couleur });
      tx(lx + 22 + 15 * c.nom.length, BRK + 16, `${polesDe(doc, c)} ${c.calibre} A`, { w: 600 });
      tx(lx + 16, BRK + 36, cableDe(doc, c), { c: MUT });
      const desc = c.desc || TYPES_CIRCUIT[c.type].nom;
      decoupe(desc, Math.floor((w - 50) / 6.6), 3).forEach((l, i) => tx(lx + 12, DESC + i * 15, l, { s: 12 }));
      const rangs = num.rangees.get(c.id) || [];
      const fin = rangs.length ? ROW0 + (rangs.length - 1) * ROW : DESC + 40;
      ln(lx, BRK + 46, lx, fin);
      rangs.forEach((r, i) => {
        const yr = ROW0 + i * ROW;
        const last = lx + 44 + (r.length - 1) * PAS;
        ln(lx, yr, last, yr);
        r.forEach((it, j) => {
          const S = SYMBOLES[it.type];
          const ex = lx + 44 + j * PAS;
          const k = 0.8;
          let g2;
          if (S.mural) g2 = `<g transform="translate(${ex} ${yr - 20 * k}) scale(${k})" style="color:${INK}">${S.draw(it)}</g>`;
          else { ln(ex, yr, ex, yr - 7); g2 = `<g transform="translate(${ex} ${yr - 7 - 15 * k}) scale(${k})" style="color:${INK}">${S.draw(it)}</g>`; }
          P.push(g2.replace(/var\(--paper\)/g, '#ffffff'));
          tx(ex, yr + 16, num.codes.get(it.id) || '', { s: 11, w: 700, c: c.couleur, a: 'middle' });
        });
        const t = texteRangee(r);
        if (t) tx(last + 26, yr + 4, t.length > 30 ? t.slice(0, 29) + '…' : t, { s: 11, c: MUT });
      });
      bas = Math.max(bas, fin + 40);
      cx += w;
    }
    x += gw + 24;
  }
  const xFin = Math.max(x, LM + 200);
  const W = Math.max(xFin + 30, 1180);
  corps.push(...P.splice(P0));

  // Alimentation, comptage, protection générale, différentiel de tête, jeu de barres.
  tx(X0 - 10, 34, `Réseau ${R.nom}`, { w: 600 });
  tx(X0 - 10, 50, `Branchement ${T.general} A`, { c: MUT });
  ln(X0, 60, X0, 84);
  P.push(`<rect x="${X0 - 24}" y="84" width="48" height="40" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`);
  tx(X0, 109, 'kWh', { a: 'middle', w: 600 });
  tx(X0 + 34, 102, T.compteur || 'Compteur', { s: 11, c: MUT });
  ln(X0, 124, X0, 160);
  disj(X0, 160);
  tx(X0 + 16, 176, 'Disjoncteur général', { w: 600 });
  tx(X0 + 16, 192, `${R.poles} ${T.general} A`, { c: MUT });
  ln(X0, 206, X0, 226);
  if (head) {
    diff(X0, 226);
    tx(X0 + 16, 240, head.nom, { w: 600 });
    tx(X0 + 16, 256, `${head.sens} mA · type ${head.type} · ${head.calibre} A`, { c: MUT });
    ln(X0, 272, X0, BUS);
  } else {
    P.push(`<line x1="${X0}" y1="226" x2="${X0}" y2="${BUS}" stroke="${ROUGE}" stroke-width="1.6"/>`);
    tx(X0 + 16, 252, 'Pas de différentiel de tête', { c: ROUGE, w: 600 });
  }
  P.push(`<line x1="${X0}" y1="${BUS}" x2="${Math.max(xFin - 24, X0 + 40)}" y2="${BUS}" stroke="${INK}" stroke-width="3.2"/>`);

  // Cadre du tableau.
  P.push(`<rect x="40" y="140" width="${xFin - 40}" height="${BRK + 56 - 140}" fill="none" stroke="${SKY}" stroke-width="1.4" stroke-dasharray="8 5" rx="6"/>`);
  tx(X0 + 16, 156, 'Tableau de répartition', { s: 11, c: SKY, w: 600 });

  // Prise de terre.
  const yt = 350;
  ln(X0, yt, X0, yt + 34);
  P.push(`<path d="M${X0 - 14},${yt + 34} H${X0 + 14} M${X0 - 9},${yt + 40} H${X0 + 9} M${X0 - 4},${yt + 46} H${X0 + 4}" stroke="${INK}" stroke-width="1.8"/>`);
  tx(X0 - 50, yt - 8, 'Prise de terre', { w: 600 });
  tx(X0 + 20, yt + 16, `RE = ${T.re || '…'} Ω`, { w: 600 });
  tx(X0 + 20, yt + 32, T.electrode || '', { s: 11, c: MUT });
  tx(X0 - 50, yt + 66, `Conducteur de terre ${fmt(T.terreSection)} mm² Cu`, { s: 11, c: MUT });
  tx(X0 - 50, yt + 82, 'Liaisons équipotentielles', { s: 11, c: MUT });
  tx(X0 - 50, yt + 96, 'principale et supplémentaires', { s: 11, c: MUT });

  // Cartouche.
  const H = bas + 190;
  const yc = H - 160;
  const date = new Date().toLocaleDateString('fr-BE');
  P.push(`<rect x="20" y="${yc}" width="${W - 40}" height="140" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`);
  const c1 = 36, c2 = Math.round(W * 0.36), c3 = Math.round(W * 0.62);
  P.push(`<line x1="${c2 - 16}" y1="${yc}" x2="${c2 - 16}" y2="${yc + 140}" stroke="${INK}"/><line x1="${c3 - 16}" y1="${yc}" x2="${c3 - 16}" y2="${yc + 140}" stroke="${INK}"/>`);
  tx(c1, yc + 32, 'Schéma unifilaire', { s: 22, w: 700 });
  tx(c1, yc + 56, doc.titre || '', { s: 14, w: 600 });
  tx(c1, yc + 78, T.adresse ? `Adresse : ${T.adresse}` : 'Adresse : …', { c: MUT });
  tx(c1, yc + 96, T.proprietaire ? `Propriétaire : ${T.proprietaire}` : 'Propriétaire : …', { c: MUT });
  tx(c1, yc + 124, `Établi selon le RGIE Livre 1 · ${date} · feuille 1/1`, { s: 11, c: MUT });
  tx(c2, yc + 28, 'Installation', { w: 600 });
  tx(c2, yc + 48, `${R.nom} · branchement ${T.general} A`, { s: 11 });
  tx(c2, yc + 66, `${doc.circuits.length} circuits · ${T.diffs.length} différentiels`, { s: 11 });
  tx(c2, yc + 84, `Terre : RE = ${T.re || '…'} Ω · ${fmt(T.terreSection)} mm² Cu`, { s: 11 });
  tx(c2, yc + 102, 'Repères : lettre du circuit + numéro du point,', { s: 11, c: MUT });
  tx(c2, yc + 118, 'identiques sur le plan de position.', { s: 11, c: MUT });
  tx(c3, yc + 28, 'Installateur', { w: 600 });
  decoupe(T.installateur || '…', 46, 2).forEach((l, i) => tx(c3, yc + 48 + i * 16, l, { s: 11 }));
  const bw = (W - 40 - (c3 - 16) - 36) / 2;
  P.push(`<rect x="${c3}" y="${yc + 84}" width="${bw}" height="44" fill="none" stroke="${MUT}"/><rect x="${c3 + bw + 12}" y="${yc + 84}" width="${bw}" height="44" fill="none" stroke="${MUT}"/>`);
  tx(c3 + 6, yc + 98, 'Signature installateur', { s: 10, c: MUT });
  tx(c3 + bw + 18, yc + 98, 'Visa organisme agréé', { s: 10, c: MUT });

  const texte = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Inter, Arial, sans-serif"><rect width="${W}" height="${H}" fill="#ffffff"/>${P.join('')}${corps.join('')}</svg>`;
  return { w: W, h: H, texte };
}

function decoupe(t, n, max) {
  const mots = String(t).split(/\s+/);
  const out = [];
  let l = '';
  for (const m of mots) {
    if ((l + ' ' + m).trim().length > n && l) { out.push(l); l = m; } else l = (l + ' ' + m).trim();
  }
  if (l) out.push(l);
  if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].slice(0, n - 1) + '…'; }
  return out;
}
