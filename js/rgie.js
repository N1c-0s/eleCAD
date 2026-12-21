// eleCAD — règles du RGIE (Belgique) : repérage, locaux, contrôles, répartition des différentiels.
// Fonctions pures : elles lisent le document et ne touchent pas à l'affichage.

const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sans I ni O, pour éviter la confusion avec 1 et 0

const RESEAUX = {
  '1N230': { nom: '1N 230 V (monophasé)', conducteurs: 3, poles: '2P', tri: { conducteurs: 0, poles: '' } },
  '3x230': { nom: '3 × 230 V (triphasé sans neutre)', conducteurs: 3, poles: '2P', tri: { conducteurs: 4, poles: '3P' } },
  '3N400': { nom: '3N 400 V (triphasé avec neutre)', conducteurs: 3, poles: '2P', tri: { conducteurs: 5, poles: '4P' } },
};

const CABLES = ['XVB', 'XGB', 'EXVB', 'VOB (sous tube)', 'H07V-U (sous tube)', 'VVB'];

function tableauDefaut() {
  return {
    reseau: '1N230', general: 40, compteur: 'Compteur électronique', re: 25, terreSection: 16, electrode: 'Boucle de terre',
    adresse: '', proprietaire: '', installateur: '', diffs: [],
  };
}

function lettreSuivante(doc) {
  const pris = new Set(doc.circuits.map((c) => c.nom));
  for (const l of LETTRES) if (!pris.has(l)) return l;
  for (const a of LETTRES) for (const b of LETTRES) if (!pris.has(a + b)) return a + b;
  return '?';
}

function nouveauCircuit(doc, type, couleur) {
  const T = TYPES_CIRCUIT[type];
  return { id: Math.random().toString(36).slice(2, 9), nom: lettreSuivante(doc), type, desc: '', couleur, section: T.section, calibre: T.calibre, cable: 'XVB', tri: false, diff: null };
}

const kindDe = (it) => SYMBOLES[it.type]?.kind || 'divers';
const estFixe = (it) => it.type === 'four' || FIXES.includes(kindDe(it));
const sens = (d) => d ? +d.sens : Infinity;

/* ---------- Locaux : texte de pièce le plus proche, sans traverser de mur ---------- */

function coupe(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}

function localDe(doc, it) {
  const pieces = doc.items.filter((i) => i.type === 'texte' && i.label && i.niv === it.niv);
  const nv = (doc.niveaux || []).length > 1 ? (doc.niveaux.find((n) => n.id === it.niv)?.nom || '') : '';
  const pre = (t) => (nv ? (t ? `${nv} · ${t}` : nv) : t);
  if (!pieces.length) return pre('');
  const tri = pieces.map((p) => ({ p, d: Math.hypot(p.x - it.x, p.y - it.y) })).sort((a, b) => a.d - b.d);
  const murs = doc.murs.filter((m) => m.niv === it.niv);
  for (const { p } of tri) {
    const bloque = murs.some((m) => coupe(it, p, { x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 }));
    if (!bloque) return pre(p.label);
  }
  return pre(tri[0].p.label);
}

const HUMIDE = /bain|douche|salle d.?eau|sdb/i;

/* ---------- Repérage : rangées du schéma et codes A1, A2… ---------- */

function numerotation(doc) {
  const codes = new Map();
  const rangees = new Map();
  const ordre = new Map(doc.items.map((it, i) => [it.id, i]));
  for (const c of doc.circuits) {
    const its = doc.items.filter((i) => i.circuit === c.id);
    const ids = new Set(its.map((i) => i.id));
    const parent = new Map(its.map((i) => [i.id, i.id]));
    const racine = (x) => { while (parent.get(x) !== x) x = parent.get(x); return x; };
    for (const l of doc.liens) {
      if (!ids.has(l.a) || !ids.has(l.b)) continue;
      const ka = kindDe(doc.items[ordre.get(l.a)]), kb = kindDe(doc.items[ordre.get(l.b)]);
      if (ka !== 'commande' && kb !== 'commande' && ka !== 'volet' && kb !== 'volet') continue;
      parent.set(racine(l.a), racine(l.b));
    }
    const groupes = new Map();
    for (const it of its) {
      const r = racine(it.id);
      if (!groupes.has(r)) groupes.set(r, []);
      groupes.get(r).push(it);
    }
    const lignes = [...groupes.values()].map((g) => {
      const cmd = g.filter((i) => kindDe(i) === 'commande');
      const autres = g.filter((i) => kindDe(i) !== 'commande');
      return [...cmd, ...autres];
    }).sort((a, b) => Math.min(...a.map((i) => ordre.get(i.id))) - Math.min(...b.map((i) => ordre.get(i.id))));
    let n = 0;
    for (const l of lignes) for (const it of l) codes.set(it.id, c.nom + (++n));
    rangees.set(c.id, lignes);
  }
  return { codes, rangees };
}

// Nombre de points au sens du RGIE 5.3.5.2 : socle simple ou multiple = 1, appareil fixe = 1,
// groupe de luminaires à commande commune = 1 (circuit mixte). Les luminaires d'un circuit d'éclairage pur ne comptent pas.
function points(doc, c, num) {
  const lignes = num.rangees.get(c.id) || [];
  let n = 0;
  for (const l of lignes) {
    const lum = l.some((i) => kindDe(i) === 'lumiere');
    for (const it of l) {
      const k = kindDe(it);
      if (k === 'prise' || k === 'specialise' || estFixe(it)) n++;
    }
    if (lum && c.type !== 'eclairage') n++;
  }
  return n;
}

function socles(doc, c) {
  return doc.items.filter((i) => i.circuit === c.id && (kindDe(i) === 'prise' || kindDe(i) === 'specialise' || estFixe(i))).length;
}

// Le circuit doit-il être derrière un différentiel 30 mA ? (RGIE, AR du 5 mars 2023)
function besoin30(doc, c) {
  const its = doc.items.filter((i) => i.circuit === c.id);
  return its.some((i) => ['prise', 'lumiere'].includes(kindDe(i)) || ['lavelinge', 'sechelinge', 'lavevaisselle'].includes(i.type) || HUMIDE.test(localDe(doc, i)));
}

function humide(doc, c) {
  return doc.items.some((i) => i.circuit === c.id && (['lavelinge', 'sechelinge', 'lavevaisselle'].includes(i.type) || HUMIDE.test(localDe(doc, i))));
}

function tete(doc) { return doc.tableau.diffs.find((d) => !d.parent); }
function diffDe(doc, c) { return doc.tableau.diffs.find((d) => d.id === c.diff); }

/* ---------- Contrôles ---------- */

function verifierRGIE(doc, num) {
  const err = [], att = [], info = [];
  const T = doc.tableau;
  const nomS = (it) => SYMBOLES[it.type]?.nom || it.type;
  const liste = (its) => [...new Set(its.map(nomS))].join(', ');

  // Circuits
  for (const c of doc.circuits) {
    const TC = TYPES_CIRCUIT[c.type];
    const its = doc.items.filter((i) => i.circuit === c.id);
    const max = CALIBRE_MAX[c.section];
    if (max && c.calibre > max) err.push(`Circuit ${c.nom} : disjoncteur ${c.calibre} A sur ${fmt(c.section)} mm² (maximum ${max} A, tableau 4.11).`);
    if (its.some((i) => kindDe(i) === 'prise') && c.section < 2.5) err.push(`Circuit ${c.nom} : un circuit avec des prises demande au moins 2,5 mm².`);
    const mauvais = TC.accepte ? its.filter((i) => !TC.accepte.includes(kindDe(i))) : [];
    if (mauvais.length) err.push(`Circuit ${c.nom} (${TC.nom.toLowerCase()}) : ${liste(mauvais)} n'a pas sa place sur ce type de circuit.`);
    const n = points(doc, c, num);
    if ((c.type === 'prises' || c.type === 'mixte') && n > 8) err.push(`Circuit ${c.nom} : ${n} points pour 8 au maximum (socle simple ou multiple, appareil fixe ou groupe de luminaires = 1 point).`);
    const dedies = its.filter((i) => DEDIES.includes(i.type));
    const autres = its.filter((i) => kindDe(i) !== 'commande');
    if (dedies.length && autres.length > 1) err.push(`Circuit ${c.nom} : ${liste(dedies)} doit avoir son propre circuit.`);
    if (!its.length) att.push(`Circuit ${c.nom} : aucun point raccordé.`);
  }

  // Installation
  const sans = doc.items.filter((i) => !i.circuit && !SANS_CIRCUIT.includes(kindDe(i)));
  if (sans.length) att.push(`${sans.length} équipement${sans.length > 1 ? 's' : ''} sans circuit : ${liste(sans)}.`);
  const cmd = doc.items.filter((i) => ['simple', 'vaetvient', 'double', 'poussoir', 'detecteur'].includes(i.type) && !doc.liens.some((l) => l.a === i.id || l.b === i.id));
  if (cmd.length) att.push(`${cmd.length} commande${cmd.length > 1 ? 's' : ''} reliée${cmd.length > 1 ? 's' : ''} à aucun point (outil Liaison).`);
  const nbLocaux = doc.items.filter((i) => i.type === 'texte').length;
  const circEcl = doc.circuits.filter((c) => doc.items.some((i) => i.circuit === c.id && kindDe(i) === 'lumiere'));
  if (nbLocaux > 2 && circEcl.length < 2) err.push('Plus de deux locaux : il faut au moins deux circuits d\u2019éclairage distincts (5.3.5.2).');

  // Tableau et différentiels
  const h = tete(doc);
  if (!h) err.push('Aucun différentiel de tête : un différentiel de 300 mA au plus est requis à l\u2019origine de l\u2019installation.');
  else {
    if (+h.sens > 300) err.push(`Différentiel de tête de ${h.sens} mA : 300 mA au plus.`);
    if (+h.calibre < +T.general) att.push(`Différentiel de tête ${h.calibre} A pour un branchement de ${T.general} A : vérifiez qu\u2019il est protégé contre les surcharges (coordination).`);
  }
  for (const d of T.diffs) if (d.type === 'AC') err.push(`${d.nom} : le type AC n\u2019est plus admis (AR du 5 mars 2023). Utilisez au moins un type A.`);
  for (const c of doc.circuits) if (!diffDe(doc, c)) err.push(`Circuit ${c.nom} : aucun différentiel en amont.`);

  const d30 = T.diffs.filter((d) => +d.sens <= 30 && d.parent);
  const re = +T.re;
  if (!(re > 0)) att.push('Indiquez la résistance de dispersion de la prise de terre (RE), mesurée par l\u2019organisme agréé.');
  else if (re <= 30) {
    for (const c of doc.circuits) {
      if (besoin30(doc, c) && !(sens(diffDe(doc, c)) <= 30)) err.push(`Circuit ${c.nom} : prises, éclairage, salle de bain ou lave-linge/sèche-linge/lave-vaisselle doivent être derrière un différentiel de 30 mA au plus.`);
    }
    for (const d of d30) {
      const n = doc.circuits.filter((c) => c.diff === d.id).length;
      if (n > 8) err.push(`${d.nom} : ${n} circuits pour 8 au maximum par différentiel 30 mA.`);
    }
  } else {
    if (re > 100) att.push(`RE = ${re} Ω : valeur élevée. Faites vérifier et améliorer la prise de terre avec l\u2019organisme agréé.`);
    if (d30.length < 2) err.push(`RE > 30 Ω : au moins deux différentiels de 30 mA sont requis directement après le différentiel de tête.`);
    for (const d of d30) {
      const n = doc.circuits.filter((c) => c.diff === d.id).reduce((s, c) => s + socles(doc, c), 0);
      if (n > 16) err.push(`${d.nom} : ${n} socles ou appareils fixes pour 16 au maximum (RE > 30 Ω).`);
    }
    for (const c of doc.circuits) {
      if (besoin30(doc, c) && !(sens(diffDe(doc, c)) <= 100)) err.push(`Circuit ${c.nom} : avec RE > 30 Ω, ce circuit doit être derrière un différentiel de 100 mA au plus.`);
    }
  }
  for (const c of doc.circuits.filter((x) => x.type === 'irve')) {
    const d = diffDe(doc, c);
    if (!d || +d.sens > 30) err.push(`Circuit ${c.nom} (borne VE) : différentiel 30 mA propre au point de recharge requis.`);
    else {
      if (doc.circuits.some((x) => x.diff === d.id && x.id !== c.id)) err.push(`Circuit ${c.nom} (borne VE) : son différentiel ne doit protéger aucun autre circuit.`);
      if (!['B', 'A+6mA'].includes(d.type)) att.push(`Circuit ${c.nom} (borne VE) : prévoyez un type B, ou un type A avec détection 6 mA DC (souvent intégrée à la borne).`);
    }
  }
  if (doc.circuits.some((c) => humide(doc, c))) info.push('Le différentiel 30 mA de la salle de bain et des lave-linge, sèche-linge et lave-vaisselle ne peut pas être à réenclenchement automatique.');
  if (!T.installateur) att.push('Renseignez les coordonnées de l\u2019installateur dans l\u2019onglet Tableau : elles doivent figurer sur les schémas.');
  return { err, att, info };
}

/* ---------- Répartition automatique des différentiels ---------- */

function repartir(doc) {
  const T = doc.tableau;
  const uid = () => Math.random().toString(36).slice(2, 9);
  const cal = (x) => (+x <= 40 ? 40 : 63);
  const head = { id: uid(), nom: 'Différentiel général', sens: 300, type: 'A', calibre: cal(T.general), parent: null };
  const diffs = [head];
  const irve = doc.circuits.filter((c) => c.type === 'irve');
  const autres = doc.circuits.filter((c) => c.type !== 'irve');
  const re = +T.re;
  // RE > 30 Ω : 16 socles max par différentiel 30 mA ; sinon 8 circuits max.
  const nb = Math.max(2, Math.ceil(autres.length / 8));
  const groupes = Array.from({ length: autres.length ? nb : 0 }, () => []);
  // Répartit chaque famille de circuits sur les différentiels (éclairage d'abord), pour qu'un déclenchement
  // ne coupe pas toute la lumière ni toutes les prises.
  const ordre = ['eclairage', 'mixte', 'prises', 'dedie', 'cuisson', 'chauffeeau', 'chauffage', 'volets', 'vmc', 'autre'];
  const tries = [...autres].sort((a, b) => ordre.indexOf(a.type) - ordre.indexOf(b.type));
  const lim = re > 30 ? 16 : 8;
  const charge = (g, c) => (re > 30 ? g.reduce((s, x) => s + socles(doc, x), 0) + socles(doc, c) : g.length + 1);
  let k = 0;
  for (const c of tries) {
    let place = false;
    for (let e = 0; e < groupes.length; e++) {
      const j = (k + e) % groupes.length;
      if (charge(groupes[j], c) <= lim) { groupes[j].push(c); k = j + 1; place = true; break; }
    }
    if (!place) groupes.push([c]);
  }
  groupes.forEach((g, i) => {
    const d = { id: uid(), nom: `Différentiel ${i + 1}`, sens: 30, type: 'A', calibre: 40, parent: head.id };
    diffs.push(d);
    for (const c of g) c.diff = d.id;
  });
  irve.forEach((c, i) => {
    const d = { id: uid(), nom: `Différentiel borne VE${irve.length > 1 ? ' ' + (i + 1) : ''}`, sens: 30, type: 'B', calibre: 40, parent: head.id };
    diffs.push(d);
    c.diff = d.id;
  });
  T.diffs = diffs;
}

/* ---------- Libellés ---------- */

function fmt(n) { return String(n).replace('.', ','); }

function cableDe(doc, c) {
  const R = RESEAUX[doc.tableau.reseau] || RESEAUX['1N230'];
  const n = c.tri && R.tri.conducteurs ? R.tri.conducteurs : R.conducteurs;
  return `${c.cable || 'XVB'} ${n}G${fmt(c.section)}`;
}

function polesDe(doc, c) {
  const R = RESEAUX[doc.tableau.reseau] || RESEAUX['1N230'];
  return c.tri && R.tri.poles ? R.tri.poles : R.poles;
}

/* ---------- Reprise des plans enregistrés avec l'ancienne version (règles françaises) ---------- */

function migrer(d) {
  if (!d.tableau) d.tableau = tableauDefaut();
  const map = { prises16: 'prises', prises20: 'prises', specialise: 'dedie' };
  let i = 0;
  const renomme = d.circuits.every((c) => /^C\d+$/.test(c.nom));
  for (const c of d.circuits) {
    c.type = map[c.type] || c.type;
    if (!TYPES_CIRCUIT[c.type]) c.type = 'autre';
    const T = TYPES_CIRCUIT[c.type];
    if (typeof c.section !== 'number') c.section = T.section;
    if (typeof c.calibre !== 'number') c.calibre = T.calibre;
    if (!c.cable) c.cable = 'XVB';
    if (c.diff === undefined) c.diff = null;
    if (renomme) c.nom = LETTRES[i++] || c.nom;
  }
  if (!d.tableau.diffs.length && d.circuits.length) repartir(d);
  return d;
}
