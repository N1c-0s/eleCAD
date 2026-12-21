// eleCAD — catalogue des symboles et des types de circuits.
// Coordonnées locales en centimètres, centrées sur (0,0).
// Pour les équipements muraux, le « dos » du symbole (côté mur) est vers +y.

const TRAIT = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
const TRAIT_FIN = TRAIT.replace('2.2', '1.6');

function txt(t, y = 0, s = 11) {
  return `<text x="0" y="${y}" font-size="${s}" text-anchor="middle" dominant-baseline="central" fill="currentColor" stroke="none" font-family="Inter, Arial, sans-serif" font-weight="600">${t}</text>`;
}

// Prise 2P+T : demi-cercle, diamètre, tige vers le mur et repère de terre.
function prise(lettres = '', double = false) {
  const p = (dx) => `<path ${TRAIT} d="M${dx},20 V10 M${dx - 11},10 H${dx + 11} M${dx - 11},10 A11,11 0 0 1 ${dx + 11},10 M${dx},-1 V-7"/>`;
  const corps = double ? p(-11) + p(11) : p(0);
  return corps + (lettres ? txt(lettres, -16, 9) : '');
}

function inter(lignes) {
  return `<circle cx="0" cy="6" r="6" ${TRAIT}/>` + lignes.map(d => `<path ${TRAIT} d="${d}"/>`).join('');
}

// kind : sert au contrôle des circuits (voir TYPES_CIRCUIT).
// mural : le symbole se colle au mur le plus proche ; archi : il s'insère dans le mur.
const SYMBOLES = {
  // Architecture
  porte: {
    nom: 'Porte', cat: 'Architecture', kind: 'archi', archi: true,
    draw: (it) => {
      const L = it.w || 80, t = it.t || 20;
      return `<rect x="${-L / 2}" y="${-t / 2 - 1}" width="${L}" height="${t + 2}" fill="var(--paper)" stroke="none"/>` +
        `<path ${TRAIT_FIN} d="M${-L / 2},${-t / 2} V${-t / 2 - L} A${L},${L} 0 0 1 ${L / 2},${-t / 2}"/>` +
        `<path fill="none" stroke="currentColor" stroke-width="1.6" d="M${-L / 2},${-t / 2} V${t / 2} M${L / 2},${-t / 2} V${t / 2}"/>`;
    },
  },
  fenetre: {
    nom: 'Fenêtre', cat: 'Architecture', kind: 'archi', archi: true,
    draw: (it) => {
      const L = it.w || 120, t = it.t || 20;
      return `<rect x="${-L / 2}" y="${-t / 2 - 1}" width="${L}" height="${t + 2}" fill="var(--paper)" stroke="none"/>` +
        `<rect x="${-L / 2}" y="${-t / 2}" width="${L}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.6"/>` +
        `<path fill="none" stroke="currentColor" stroke-width="1.6" d="M${-L / 2},${-t / 6} H${L / 2} M${-L / 2},${t / 6} H${L / 2}"/>`;
    },
  },
  texte: {
    nom: 'Texte / pièce', cat: 'Architecture', kind: 'texte',
    draw: (it) => `<text x="0" y="0" font-size="${it.fs || 28}" text-anchor="middle" dominant-baseline="central" fill="currentColor" font-family="Outfit, Inter, Arial, sans-serif" font-weight="600">${esc(it.label || 'Pièce')}</text>`,
    icone: () => txt('Aa', 0, 22),
  },

  // Éclairage
  point: { nom: 'Point lumineux (DCL)', cat: 'Éclairage', kind: 'lumiere',
    draw: () => `<circle r="12" ${TRAIT}/><path ${TRAIT} d="M-8.5,-8.5 L8.5,8.5 M8.5,-8.5 L-8.5,8.5"/>` },
  applique: { nom: 'Applique murale', cat: 'Éclairage', kind: 'lumiere', mural: true,
    draw: () => `<circle cy="-2" r="10" ${TRAIT}/><path ${TRAIT} d="M-7,-9 L7,5 M7,-9 L-7,5 M0,8 V20 M-12,20 H12"/>` },
  spot: { nom: 'Spot encastré', cat: 'Éclairage', kind: 'lumiere',
    draw: () => `<circle r="7" ${TRAIT}/><circle r="2.5" fill="currentColor"/><path ${TRAIT} d="M-11,0 H-7 M7,0 H11 M0,-11 V-7 M0,7 V11"/>` },
  reglette: { nom: 'Réglette / ruban LED', cat: 'Éclairage', kind: 'lumiere',
    draw: () => `<rect x="-20" y="-5" width="40" height="10" ${TRAIT}/><path ${TRAIT} d="M-20,0 H20"/>` },
  sortie: { nom: 'Sortie de câble', cat: 'Éclairage', kind: 'lumiere',
    draw: () => `<circle r="10" ${TRAIT}/>` + txt('SC', 0, 9) },

  // Commandes
  simple: { nom: 'Interrupteur simple', cat: 'Commandes', kind: 'commande', mural: true,
    draw: () => inter(['M4.5,2 L12,-12 L17,-9']) },
  vaetvient: { nom: 'Va-et-vient', cat: 'Commandes', kind: 'commande', mural: true,
    draw: () => inter(['M4.5,2 L12,-12 L17,-9', 'M-4.5,10 L-12,19 L-17,16']) },
  double: { nom: 'Double allumage', cat: 'Commandes', kind: 'commande', mural: true,
    draw: () => inter(['M4.5,2 L12,-12 L17,-9', 'M1,0 L6,-16 L11,-13']) },
  poussoir: { nom: 'Bouton poussoir', cat: 'Commandes', kind: 'commande', mural: true,
    draw: () => `<circle cy="4" r="8" ${TRAIT}/><circle cy="4" r="3" fill="currentColor"/>` },
  detecteur: { nom: 'Détecteur de présence', cat: 'Commandes', kind: 'commande',
    draw: () => `<rect x="-11" y="-11" width="22" height="22" ${TRAIT}/>` + txt('DP', 0, 9) },
  telerupteur: { nom: 'Télérupteur', cat: 'Commandes', kind: 'commande',
    draw: () => `<rect x="-12" y="-10" width="24" height="20" ${TRAIT}/>` + txt('TL', 0, 9) },
  volet: { nom: 'Commande volet roulant', cat: 'Commandes', kind: 'volet', mural: true,
    draw: () => `<rect x="-11" y="-8" width="22" height="22" ${TRAIT}/><path fill="currentColor" d="M0,-5 L5,1 H-5 Z M0,11 L5,5 H-5 Z"/>` },

  // Prises
  prise: { nom: 'Prise 16 A', cat: 'Prises', kind: 'prise', mural: true, draw: () => prise() },
  prise2: { nom: 'Prise double', cat: 'Prises', kind: 'prise', mural: true, draw: () => prise('', true) },
  prisecom: { nom: 'Prise commandée', cat: 'Prises', kind: 'prise', mural: true,
    draw: () => prise() + `<path ${TRAIT_FIN} d="M14,-12 L20,-18"/>` },
  usb: { nom: 'Prise + USB', cat: 'Prises', kind: 'prise', mural: true, draw: () => prise('USB') },

  // Circuits spécialisés
  cuisson: { nom: 'Taque de cuisson', cat: 'Spécialisés', kind: 'cuisson', mural: true, draw: () => prise('TC') },
  four: { nom: 'Four', cat: 'Spécialisés', kind: 'specialise', mural: true, draw: () => prise('F') },
  lavelinge: { nom: 'Lave-linge', cat: 'Spécialisés', kind: 'specialise', mural: true, draw: () => prise('LL') },
  lavevaisselle: { nom: 'Lave-vaisselle', cat: 'Spécialisés', kind: 'specialise', mural: true, draw: () => prise('LV') },
  sechelinge: { nom: 'Sèche-linge', cat: 'Spécialisés', kind: 'specialise', mural: true, draw: () => prise('SL') },
  congelateur: { nom: 'Congélateur', cat: 'Spécialisés', kind: 'prise', mural: true, draw: () => prise('CG') },
  chauffeeau: { nom: 'Boiler (chauffe-eau)', cat: 'Spécialisés', kind: 'chauffeeau',
    draw: () => `<circle r="14" ${TRAIT}/>` + txt('CE', 0, 11) },
  irve: { nom: 'Borne de recharge VE', cat: 'Spécialisés', kind: 'irve', mural: true,
    draw: () => `<rect x="-16" y="-10" width="32" height="24" ${TRAIT}/>` + txt('IRVE', 2, 8) },

  // Communication
  rj45: { nom: 'Prise RJ45', cat: 'Communication', kind: 'reseau', mural: true,
    draw: () => `<rect x="-12" y="-8" width="24" height="20" ${TRAIT}/><path ${TRAIT} d="M0,12 V20"/>` + txt('RJ', 2, 9) },
  tv: { nom: 'Prise TV', cat: 'Communication', kind: 'reseau', mural: true,
    draw: () => `<circle cy="2" r="11" ${TRAIT}/><path ${TRAIT} d="M0,13 V20"/>` + txt('TV', 2, 9) },
  interphone: { nom: 'Interphone / visiophone', cat: 'Communication', kind: 'reseau', mural: true,
    draw: () => `<rect x="-10" y="-12" width="20" height="26" rx="3" ${TRAIT}/>` + txt('IP', 1, 9) },
  coffret: { nom: 'Coffret de communication', cat: 'Communication', kind: 'reseau', mural: true,
    draw: () => `<rect x="-18" y="-10" width="36" height="24" ${TRAIT}/>` + txt('GTL', 2, 9) },

  // Chauffage & ventilation
  radiateur: { nom: 'Radiateur', cat: 'Chauffage & ventilation', kind: 'chauffage', mural: true,
    draw: () => `<rect x="-20" y="2" width="40" height="14" ${TRAIT}/><path ${TRAIT_FIN} d="M-16,9 L-12,4 L-8,14 L-4,4 L0,14 L4,4 L8,14 L12,4 L16,9"/>` },
  seche: { nom: 'Sèche-serviettes', cat: 'Chauffage & ventilation', kind: 'chauffage', mural: true,
    draw: () => `<rect x="-14" y="-12" width="28" height="28" ${TRAIT}/><path ${TRAIT_FIN} d="M-14,-5 H14 M-14,2 H14 M-14,9 H14"/>` },
  vmc: { nom: 'VMC (bouche)', cat: 'Chauffage & ventilation', kind: 'vmc',
    draw: () => `<circle r="13" ${TRAIT}/>` + txt('VMC', 0, 8) },
  thermostat: { nom: 'Thermostat', cat: 'Chauffage & ventilation', kind: 'commande', mural: true,
    draw: () => `<rect x="-11" y="-10" width="22" height="22" ${TRAIT}/>` + txt('T°', 1, 10) },

  // Sécurité
  daaf: { nom: 'Détecteur de fumée (DAAF)', cat: 'Sécurité', kind: 'securite',
    draw: () => `<circle r="12" ${TRAIT}/>` + txt('D', 0, 12) },
  alarme: { nom: 'Centrale d\u2019alarme', cat: 'Sécurité', kind: 'securite', mural: true,
    draw: () => `<rect x="-14" y="-10" width="28" height="24" ${TRAIT}/>` + txt('AL', 2, 9) },

  // Distribution
  tableau: { nom: 'Tableau électrique', cat: 'Distribution', kind: 'tableau', mural: true,
    draw: () => `<rect x="-22" y="-6" width="44" height="22" ${TRAIT}/><path fill="currentColor" d="M-22,16 L22,-6 V16 Z"/>` },
  disjoncteur: { nom: 'Disjoncteur de branchement', cat: 'Distribution', kind: 'tableau', mural: true,
    draw: () => `<rect x="-14" y="-6" width="28" height="22" ${TRAIT}/>` + txt('AGCP', 5, 7) },
  boite: { nom: 'Boîte de dérivation', cat: 'Distribution', kind: 'divers',
    draw: () => `<rect x="-8" y="-8" width="16" height="16" ${TRAIT}/><path ${TRAIT} d="M-8,-8 L8,8"/>` },
};

// Types de circuits — valeurs usuelles du RGIE (Livre 1) pour une habitation.
// section en mm², calibre = disjoncteur proposé par défaut (modifiable).
// max : nombre maximal de points (socles, appareils fixes, groupes de luminaires) ;
// null = pas de plafond contrôlé.
const TYPES_CIRCUIT = {
  eclairage: { nom: 'Éclairage', section: 1.5, calibre: 16, max: null, accepte: ['lumiere', 'commande'] },
  prises: { nom: 'Prises', section: 2.5, calibre: 20, max: 8, accepte: ['prise', 'commande'] },
  mixte: { nom: 'Mixte (prises + éclairage)', section: 2.5, calibre: 20, max: 8, accepte: ['prise', 'lumiere', 'commande', 'volet', 'vmc', 'chauffage'] },
  dedie: { nom: 'Circuit dédié (appareil)', section: 2.5, calibre: 20, max: 1, accepte: ['specialise', 'chauffeeau'] },
  cuisson: { nom: 'Taque / cuisinière', section: 6, calibre: 32, max: 1, accepte: ['cuisson'] },
  chauffage: { nom: 'Chauffage électrique', section: 2.5, calibre: 20, max: null, accepte: ['chauffage', 'commande'] },
  chauffeeau: { nom: 'Boiler (chauffe-eau)', section: 2.5, calibre: 20, max: 1, accepte: ['chauffeeau'] },
  volets: { nom: 'Volets / stores', section: 1.5, calibre: 16, max: null, accepte: ['volet', 'commande'] },
  vmc: { nom: 'Ventilation', section: 1.5, calibre: 16, max: null, accepte: ['vmc', 'commande'] },
  irve: { nom: 'Borne de recharge VE', section: 6, calibre: 32, max: 1, accepte: ['irve'] },
  autre: { nom: 'Autre', section: 2.5, calibre: 20, max: null, accepte: null },
};

// RGIE Livre 1, tableau 4.11 : calibre maximal du disjoncteur selon la section (cuivre, domestique).
const CALIBRE_MAX = { 1.5: 16, 2.5: 20, 4: 25, 6: 40, 10: 63, 16: 80, 25: 100, 35: 125 };
const SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35];
const CALIBRES = [2, 6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125];

// Équipements qui ne se raccordent pas à un circuit du tableau.
const SANS_CIRCUIT = ['archi', 'texte', 'reseau', 'tableau', 'divers', 'securite'];

// Appareils qui doivent avoir leur propre circuit (RGIE 5.2.1.2).
const DEDIES = ['lavelinge', 'lavevaisselle', 'sechelinge', 'four', 'cuisson'];
// Appareils fixes : comptent pour 1 point et peuvent être placés directement après le différentiel de tête.
const FIXES = ['cuisson', 'chauffage', 'chauffeeau', 'vmc', 'irve', 'volet']; // kinds ; le four est traité à part

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
