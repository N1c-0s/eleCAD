// eleCAD — demande de devis : document à envoyer aux entreprises, construit depuis le plan.

function devisDefaut() {
  return {
    nom: '', telephone: '', email: '', travaux: 'Rénovation complète', fourniture: 'Fourniture et pose',
    occupe: 'Logement inoccupé pendant les travaux', debut: '', reponse: '', notes: '',
    options: { depose: true, saignees: true, tableau: true, terre: true, schemas: true, controle: true, grd: false, domotique: false },
  };
}

const OPTIONS_DEVIS = {
  depose: 'Dépose de l\u2019ancienne installation',
  saignees: 'Saignées, tubage et rebouchage des murs',
  tableau: 'Fourniture et câblage du tableau de répartition',
  terre: 'Prise de terre (mesure, et réalisation ou amélioration si nécessaire)',
  schemas: 'Établissement et signature du schéma unifilaire et du plan de position définitifs',
  controle: 'Préparation et présence lors du contrôle par l\u2019organisme agréé',
  grd: 'Démarches auprès du gestionnaire de réseau (raccordement, compteur, puissance)',
  domotique: 'Offre en option pour une commande domotique (éclairage, volets)',
};

// Estimation grossière des longueurs : trajets à angle droit depuis le tableau, point après point,
// plus 2,5 m par point pour les descentes et remontées, plus 15 % de marge.
function longueursCables(doc, num) {
  const tab = doc.items.find((i) => i.type === 'tableau');
  const out = [];
  for (const c of doc.circuits) {
    const rangs = num.rangees.get(c.id) || [];
    const pts = rangs.flat();
    if (!pts.length) { out.push({ c, m: 0 }); continue; }
    let pos = tab || pts[0];
    let cm = 0;
    for (const p of pts) { cm += Math.abs(p.x - pos.x) + Math.abs(p.y - pos.y) + (p.niv !== pos.niv ? 300 : 0); pos = p; }
    const m = Math.ceil((cm / 100 + pts.length * 2.5) * 1.15);
    out.push({ c, m });
  }
  return out;
}

function modulesTableau(doc) {
  const T = doc.tableau;
  const R = RESEAUX[T.reseau] || RESEAUX['1N230'];
  const nP = (p) => parseInt(p, 10) || 2;
  let n = nP(R.poles); // disjoncteur général
  for (const d of T.diffs) n += nP(R.poles);
  for (const c of doc.circuits) n += c.tri && R.tri.poles ? nP(R.tri.poles) : 1;
  return { n, conseille: Math.ceil(n * 1.2) };
}

function htmlDevis(doc, num, protections, materiel) {
  const D = doc.devis, T = doc.tableau;
  const R = RESEAUX[T.reseau] || RESEAUX['1N230'];
  const e = esc;
  const date = new Date().toLocaleDateString('fr-BE');
  const its = doc.items.filter((i) => !SANS_CIRCUIT.includes(kindDe(i)) || i.type === 'tableau');
  const compter = (f) => doc.items.filter(f).length;
  const nPrises = compter((i) => kindDe(i) === 'prise');
  const nLum = compter((i) => kindDe(i) === 'lumiere');
  const nCmd = compter((i) => kindDe(i) === 'commande');
  const nApp = compter((i) => ['specialise', 'cuisson', 'chauffeeau', 'irve', 'chauffage', 'vmc', 'volet'].includes(kindDe(i)));
  const nCom = compter((i) => kindDe(i) === 'reseau');

  // Par pièce
  const pieces = new Map();
  for (const it of doc.items) {
    const S = SYMBOLES[it.type];
    if (!S || S.archi || it.type === 'texte') continue;
    const p = localDe(doc, it) || 'Sans pièce';
    if (!pieces.has(p)) pieces.set(p, new Map());
    const m = pieces.get(p);
    const k = S.nom;
    if (!m.has(k)) m.set(k, { n: 0, codes: [] });
    const o = m.get(k);
    o.n++;
    const code = num.codes.get(it.id);
    if (code) o.codes.push(code);
  }

  const cables = longueursCables(doc, num);
  const parCable = new Map();
  for (const { c, m } of cables) { const k = cableDe(doc, c); parCable.set(k, (parCable.get(k) || 0) + m); }
  const mod = modulesTableau(doc);
  const opts = Object.entries(OPTIONS_DEVIS).filter(([k]) => D.options[k]).map(([, v]) => v);

  return `<article class="feuille" id="devis-doc">
    <header class="dv-tete">
      <div><h1>Demande de devis</h1><p class="dv-sous">Installation électrique — ${e(doc.titre || '')}</p></div>
      <p class="dv-date">${date}</p>
    </header>

    <section class="dv-bloc dv-deux">
      <div><h2>Demandeur</h2>
        <p>${e(D.nom || '…')}<br>${e(D.telephone || '')}${D.telephone && D.email ? ' · ' : ''}${e(D.email || '')}</p></div>
      <div><h2>Chantier</h2>
        <p>${e(T.adresse || '…')}<br>${e(D.occupe)}${D.debut ? '<br>Début souhaité : ' + e(D.debut) : ''}${D.reponse ? '<br>Réponse souhaitée avant le : ' + e(D.reponse) : ''}</p></div>
    </section>

    <section class="dv-bloc">
      <h2>Travaux demandés</h2>
      <p><b>${e(D.travaux)}</b> de l\u2019installation électrique, <b>${e(D.fourniture.toLowerCase())}</b>, conforme au RGIE, en ${e(R.nom)}.</p>
      <ul>${opts.map((o) => `<li>${e(o)}</li>`).join('')}</ul>
    </section>

    <section class="dv-bloc">
      <h2>En résumé</h2>
      <div class="dv-chiffres">
        <div><b>${doc.circuits.length}</b><span>circuits</span></div>
        <div><b>${nPrises}</b><span>prises</span></div>
        <div><b>${nLum}</b><span>points lumineux</span></div>
        <div><b>${nCmd}</b><span>commandes</span></div>
        <div><b>${nApp}</b><span>appareils raccordés</span></div>
        <div><b>${nCom}</b><span>prises data / TV</span></div>
      </div>
    </section>

    <section class="dv-bloc">
      <h2>Tableau de répartition</h2>
      <table><thead><tr><th>Appareil</th><th class="n">Qté</th></tr></thead><tbody>
      ${protections.map(([k, n]) => `<tr><td>${e(k)}</td><td class="n">${n}</td></tr>`).join('')}
      </tbody></table>
      <p class="dv-note">Environ ${mod.n} modules ; un coffret d\u2019au moins ${mod.conseille} modules laisse environ 20 % de réserve. Branchement ${T.general} A · prise de terre ${T.re ? 'RE mesurée ' + e(String(T.re)) + ' Ω' : 'à mesurer'}.</p>
    </section>

    <section class="dv-bloc">
      <h2>Circuits</h2>
      <table><thead><tr><th>Circuit</th><th>Usage</th><th>Câble</th><th>Protection</th><th class="n">Points</th><th class="n">Câble estimé</th></tr></thead><tbody>
      ${cables.map(({ c, m }) => {
        const d = diffDe(doc, c);
        return `<tr><td><b>${e(c.nom)}</b></td><td>${e(c.desc || TYPES_CIRCUIT[c.type].nom)}</td><td>${e(cableDe(doc, c))}</td><td>${polesDe(doc, c)} ${c.calibre} A${d ? ` · ${d.sens} mA` : ''}</td><td class="n">${doc.items.filter((i) => i.circuit === c.id).length}</td><td class="n">${m} m</td></tr>`;
      }).join('')}
      </tbody></table>
      <p class="dv-note">Longueurs estimées depuis le plan (trajets à angle droit depuis le tableau, 3 m par changement de niveau, 2,5 m par point pour les descentes, 15 % de marge) : ${[...parCable.entries()].map(([k, m]) => `${e(k)} ≈ ${m} m`).join(' · ')}. À confirmer par l\u2019entreprise.</p>
    </section>

    <section class="dv-bloc">
      <h2>Détail par pièce</h2>
      ${[...pieces.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([p, m]) => `<h3>${e(p)}</h3>
        <table class="dv-piece"><colgroup><col><col style="width:60px"><col style="width:40%"></colgroup><tbody>${[...m.entries()].map(([k, o]) => `<tr><td>${e(k)}</td><td class="n">${o.n}</td><td class="dv-codes">${e(o.codes.join(', '))}</td></tr>`).join('')}</tbody></table>`).join('')}
    </section>

    <section class="dv-bloc">
      <h2>Appareillage à prévoir</h2>
      <table><thead><tr><th>Équipement</th><th>Famille</th><th class="n">Qté</th></tr></thead><tbody>
      ${materiel.filter(([, o]) => !o.S.archi).map(([, o]) => `<tr><td>${e(o.S.nom)}</td><td>${e(o.S.cat)}</td><td class="n">${o.n}</td></tr>`).join('')}
      </tbody></table>
      <p class="dv-note">Une boîte d\u2019encastrement par point (${its.filter((i) => SYMBOLES[i.type]?.mural || kindDe(i) === 'lumiere').length} au total, boîtes multiples pour les prises doubles), plus les boîtes de dérivation.</p>
    </section>

    ${D.notes ? `<section class="dv-bloc"><h2>Remarques</h2><p>${e(D.notes).replace(/\n/g, '<br>')}</p></section>` : ''}

    <section class="dv-bloc">
      <h2>Documents joints</h2>
      <ul><li>Plan de position avec repères des points (A1, A2…)</li><li>Schéma unifilaire projeté</li></ul>
      <p class="dv-note">Merci de détailler dans l\u2019offre la fourniture, la main-d\u2019œuvre, le coffret, la prise de terre et le contrôle par l\u2019organisme agréé, ainsi que la TVA applicable et le délai d\u2019exécution. Les quantités sont issues du plan et sont à vérifier lors de la visite.</p>
    </section>
  </article>`;
}
