import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AVATAR_DIR = path.resolve(__dirname, '../public/avatars');

const PALETTES = [
  { bg: '#c75b33', bg2: '#a84724', accent: '#f0d9a8', cloth: '#1c3f35', cloth2: '#d8a64a', lip: '#7c2f28' },
  { bg: '#1f4a3e', bg2: '#12322a', accent: '#e6cd97', cloth: '#c75b33', cloth2: '#f6e7c8', lip: '#7a302a' },
  { bg: '#d8a64a', bg2: '#b9822f', accent: '#15110d', cloth: '#f8f1e4', cloth2: '#1f4a3e', lip: '#7e352e' },
  { bg: '#2e3a56', bg2: '#1f2940', accent: '#e7c98c', cloth: '#d8a64a', cloth2: '#f8f1e4', lip: '#78312b' },
  { bg: '#8b3f56', bg2: '#6c2e41', accent: '#f1dcb2', cloth: '#233b47', cloth2: '#e2b65c', lip: '#7d2f31' },
  { bg: '#7a5a2e', bg2: '#5d4320', accent: '#f7ead0', cloth: '#22392f', cloth2: '#c75b33', lip: '#76322c' },
  { bg: '#3c5a4c', bg2: '#294438', accent: '#eed7a5', cloth: '#ece0c8', cloth2: '#8b3f56', lip: '#7c2f2b' },
  { bg: '#b35b3e', bg2: '#8b3f2a', accent: '#f4e2bc', cloth: '#2c3447', cloth2: '#d8a64a', lip: '#712b28' },
  { bg: '#5b4b7a', bg2: '#45365f', accent: '#ecd3a0', cloth: '#c75b33', cloth2: '#f3e2c0', lip: '#7a2f34' },
  { bg: '#8d6b3f', bg2: '#6d4f2b', accent: '#f7ecd6', cloth: '#1e4038', cloth2: '#d8a64a', lip: '#7d342e' },
  { bg: '#2c5560', bg2: '#1d3d46', accent: '#efd9a9', cloth: '#b5543a', cloth2: '#f4e6ca', lip: '#7a302f' },
  { bg: '#a44a3f', bg2: '#7f352d', accent: '#f3ddb1', cloth: '#334a3f', cloth2: '#e4b967', lip: '#752c28' },
];

const SKINS = [
  { base: '#6d4327', shadow: '#58331c', light: '#815333' },
  { base: '#8a5a34', shadow: '#704628', light: '#9c6a42' },
  { base: '#a9713f', shadow: '#8c5a30', light: '#bd8350' },
  { base: '#c08a5a', shadow: '#a06f43', light: '#d09c6c' },
  { base: '#5c3620', shadow: '#472716', light: '#6f452b' },
  { base: '#7c4a2a', shadow: '#653a1f', light: '#905c38' },
  { base: '#b98150', shadow: '#9a693d', light: '#c99261' },
  { base: '#8f6440', shadow: '#755032', light: '#a27650' },
];

const HAIRS = ['#1b1210', '#2a1811', '#3a2417', '#241611'];

function mulberry32(seed) {
  let a = seed * 2654435761;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clothingPattern(kind, uid, pal) {
  const id = `cloth${uid}`;
  let body = '';
  if (kind === 1) {
    body = `
      <rect width="80" height="80" fill="${pal.cloth}"/>
      <rect x="0" width="20" height="80" fill="${pal.cloth2}" opacity=".9"/>
      <rect x="40" width="8" height="80" fill="${pal.accent}" opacity=".75"/>
      <rect y="18" width="80" height="5" fill="${pal.accent}" opacity=".55"/>
      <rect y="58" width="80" height="5" fill="${pal.accent}" opacity=".55"/>`;
  } else if (kind === 2) {
    body = `
      <rect width="90" height="90" fill="${pal.cloth}"/>
      <circle cx="22" cy="22" r="10" fill="none" stroke="${pal.cloth2}" stroke-width="3"/>
      <circle cx="68" cy="68" r="10" fill="none" stroke="${pal.cloth2}" stroke-width="3"/>
      <circle cx="68" cy="18" r="3.2" fill="${pal.accent}"/>
      <circle cx="20" cy="68" r="3.2" fill="${pal.accent}"/>`;
  } else if (kind === 3) {
    body = `
      <rect width="80" height="60" fill="${pal.cloth}"/>
      <path d="M0 40 L10 20 L20 40 L30 20 L40 40 L50 20 L60 40 L70 20 L80 40" fill="none" stroke="${pal.cloth2}" stroke-width="4"/>
      <path d="M0 58 L10 38 L20 58 L30 38 L40 58 L50 38 L60 58 L70 38 L80 58" fill="none" stroke="${pal.accent}" stroke-width="2" opacity=".65"/>`;
  } else if (kind === 4) {
    body = `
      <rect width="60" height="60" fill="${pal.cloth}"/>
      <rect x="10" y="10" width="22" height="22" fill="${pal.cloth2}" opacity=".85"/>
      <rect x="42" y="42" width="16" height="16" fill="${pal.accent}" opacity=".6"/>
      <rect x="40" y="8" width="8" height="8" fill="${pal.cloth2}" opacity=".5"/>`;
  } else if (kind === 5) {
    body = `
      <rect width="70" height="70" fill="${pal.cloth}"/>
      <rect x="12" width="4" height="70" fill="${pal.cloth2}" opacity=".8"/>
      <rect x="34" width="2" height="70" fill="${pal.accent}" opacity=".6"/>
      <rect x="52" width="4" height="70" fill="${pal.cloth2}" opacity=".45"/>`;
  } else {
    body = `<rect width="10" height="10" fill="${pal.cloth}"/>`;
  }
  return `<pattern id="${id}" width="90" height="90" patternUnits="userSpaceOnUse">${body}</pattern>`;
}

function background(kind, uid, pal) {
  const uidp = `bg${uid}`;
  let defs = '';
  let art = '';
  if (kind === 0) {
    art = `
      <circle cx="300" cy="300" r="238" fill="${pal.bg2}" opacity=".55"/>
      <circle cx="300" cy="300" r="238" fill="none" stroke="${pal.accent}" stroke-width="1.5" opacity=".35"/>`;
  } else if (kind === 1) {
    defs = `<pattern id="${uidp}" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
      <rect width="18" height="46" fill="${pal.bg2}" opacity=".55"/></pattern>`;
    art = `<rect width="600" height="750" fill="url(#${uidp})"/>`;
  } else if (kind === 2) {
    defs = `<pattern id="${uidp}" width="34" height="34" patternUnits="userSpaceOnUse">
      <circle cx="8" cy="8" r="2.4" fill="${pal.accent}" opacity=".5"/></pattern>`;
    art = `<rect width="600" height="750" fill="url(#${uidp})"/>
      <circle cx="470" cy="140" r="118" fill="none" stroke="${pal.accent}" stroke-width="1.5" opacity=".3"/>`;
  } else if (kind === 3) {
    art = `
      <path d="M-80 660 A 330 330 0 0 1 680 660" fill="none" stroke="${pal.accent}" stroke-width="1.4" opacity=".3"/>
      <path d="M-40 660 A 290 290 0 0 1 640 660" fill="none" stroke="${pal.accent}" stroke-width="1.4" opacity=".22"/>
      <path d="M0 660 A 250 250 0 0 1 600 660" fill="none" stroke="${pal.accent}" stroke-width="1.4" opacity=".16"/>
      <circle cx="110" cy="120" r="90" fill="${pal.bg2}" opacity=".55"/>`;
  } else if (kind === 4) {
    defs = `<pattern id="${uidp}" width="80" height="80" patternUnits="userSpaceOnUse">
      <rect width="40" height="40" fill="${pal.bg2}" opacity=".32"/>
      <rect x="40" y="40" width="40" height="40" fill="${pal.bg2}" opacity=".32"/></pattern>`;
    art = `<rect width="600" height="750" fill="url(#${uidp})"/>`;
  } else {
    art = `
      <circle cx="92" cy="660" r="210" fill="${pal.bg2}" opacity=".5"/>
      <circle cx="530" cy="110" r="150" fill="${pal.bg2}" opacity=".35"/>
      <path d="M470 70 l14 30 32 5 -23 23 6 32 -29 -16 -29 16 6 -32 -23 -23 32 -5z" fill="${pal.accent}" opacity=".4"/>`;
  }
  return { defs, art };
}

function hairBack(style, hair, skin, pal, uid) {
  if (style === 'afro') {
    return `<g fill="${hair}">
      <circle cx="300" cy="228" r="142"/>
      <circle cx="192" cy="300" r="70"/>
      <circle cx="408" cy="300" r="70"/>
      <circle cx="215" cy="200" r="72"/>
      <circle cx="385" cy="200" r="72"/>
    </g>`;
  }
  if (style === 'braids') {
    return `<g fill="${hair}">
      <circle cx="300" cy="225" r="128"/>
      <path d="M198 320 q-8 150 6 240 l30 0 q-18 -120 -6 -240z"/>
      <path d="M402 320 q8 150 -6 240 l-30 0 q18 -120 6 -240z"/>
    </g>`;
  }
  if (style === 'locs') {
    return `<g fill="${hair}">
      <circle cx="300" cy="232" r="126"/>
      <path d="M195 330 l16 200 -20 8 -16 -200z"/>
      <path d="M215 340 l8 190 -16 6 -10 -192z" opacity=".8"/>
      <path d="M405 330 l-16 200 20 8 16 -200z"/>
      <path d="M385 340 l-8 190 16 6 10 -192z" opacity=".8"/>
    </g>`;
  }
  if (style === 'bantu') {
    return `<g fill="${hair}">
      <circle cx="300" cy="235" r="122"/>
      <circle cx="238" cy="155" r="36"/>
      <circle cx="362" cy="155" r="36"/>
    </g>`;
  }
  if (style === 'wrap') {
    return `<circle cx="300" cy="232" r="128" fill="${hair}"/>`;
  }
  if (style === 'short' || style === 'fade') {
    return `<circle cx="300" cy="238" r="118" fill="${hair}"/>`;
  }
  return '';
}

function hairFront(style, hair, skin, pal, uid) {
  if (style === 'afro') {
    return `<path d="M205 300 q10 -92 95 -98 q86 6 96 98 q-34 -40 -96 -38 q-62 -2 -95 38z" fill="${hair}"/>`;
  }
  if (style === 'braids') {
    return `<path d="M208 296 q14 -80 92 -84 q78 4 92 84 q-38 -34 -92 -32 q-54 -2 -92 32z" fill="${hair}"/>
      <circle cx="201" cy="520" r="9" fill="${pal.cloth2}"/>
      <circle cx="399" cy="520" r="9" fill="${pal.cloth2}"/>`;
  }
  if (style === 'locs') {
    return `<path d="M212 292 q16 -76 88 -80 q72 4 88 80 q-40 -28 -88 -26 q-48 -2 -88 26z" fill="${hair}"/>`;
  }
  if (style === 'bantu') {
    return `<path d="M210 294 q16 -78 90 -82 q74 4 90 82 q-40 -30 -90 -28 q-50 -2 -90 28z" fill="${hair}"/>`;
  }
  if (style === 'wrap') {
    return `<g>
      <path d="M188 306 q-6 -122 112 -130 q118 8 112 130 q-22 -36 -46 -50 q10 28 2 50 q-30 -40 -68 -44 q-38 4 -68 44 q-8 -22 2 -50 q-24 14 -46 50z" fill="${pal.cloth2}"/>
      <path d="M206 244 q94 -48 188 0" fill="none" stroke="${pal.accent}" stroke-width="5" opacity=".8"/>
      <path d="M214 272 q86 -38 172 0" fill="none" stroke="${pal.accent}" stroke-width="3" opacity=".5"/>
      <circle cx="402" cy="212" r="24" fill="${pal.cloth2}"/>
      <circle cx="402" cy="212" r="10" fill="${pal.accent}" opacity=".65"/>
    </g>`;
  }
  if (style === 'fade') {
    return `<path d="M212 292 q12 -68 88 -72 q76 4 88 72 q-38 -26 -88 -24 q-50 -2 -88 24z" fill="${hair}"/>`;
  }
  return `<path d="M212 294 q12 -72 88 -76 q76 4 88 76 q-38 -28 -88 -26 q-50 -2 -88 26z" fill="${hair}"/>`;
}

function faceFeatures(skin, pal, uid, opts) {
  const { beard, glasses, earring } = opts;
  const eyeWhite = '#f8f1e4';
  const iris = '#241811';
  const lash = '#2a1a12';
  return `<g>
    <ellipse cx="300" cy="330" rx="97" ry="119" fill="${skin.base}"/>
    <path d="M300 211 q-74 2 -94 76 q-2 84 40 128 q24 26 54 26 q30 0 54 -26 q42 -44 40 -128 q-20 -74 -94 -76z" fill="${skin.base}"/>
    <ellipse cx="300" cy="386" rx="72" ry="64" fill="${skin.light}" opacity=".22"/>
    <path d="M203 330 q0 80 32 116" fill="none" stroke="${skin.shadow}" stroke-width="2" opacity=".25"/>

    <path d="M238 320 q17 -14 36 0 q-18 16 -36 0z" fill="${eyeWhite}" opacity=".95"/>
    <circle cx="256" cy="320" r="7.4" fill="${iris}"/>
    <circle cx="258" cy="318" r="2" fill="${eyeWhite}"/>
    <path d="M232 303 q21 -12 44 -2" fill="none" stroke="${hairStroke(iris)}" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M326 318 q19 -14 36 0 q-18 16 -36 0z" fill="${eyeWhite}" opacity=".95"/>
    <circle cx="344" cy="320" r="7.4" fill="${iris}"/>
    <circle cx="346" cy="318" r="2" fill="${eyeWhite}"/>
    <path d="M324 301 q23 -10 44 2" fill="none" stroke="${iris}" stroke-width="4.5" stroke-linecap="round"/>

    <path d="M300 328 q-6 24 -10 32 q8 7 18 1" fill="none" stroke="${skin.shadow}" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <path d="M272 390 q28 -10 56 0 q-6 10 -28 10 q-22 0 -28 -10z" fill="${pal.lip}"/>
    <path d="M272 390 q28 16 56 0" fill="none" stroke="${skin.shadow}" stroke-width="1.6" opacity=".45"/>
    ${beard ? `<path d="M228 372 q8 84 72 90 q64 -6 72 -90 q-8 60 -30 66 q-20 16 -42 16 q-22 0 -42 -16 q-22 -6 -30 -66z" fill="${iris}" opacity=".82"/>
      <path d="M282 372 q18 -8 36 0" fill="none" stroke="${iris}" stroke-width="6" stroke-linecap="round" opacity=".75"/>` : ''}
    ${glasses ? `<g fill="none" stroke="${pal.accent}" stroke-width="2.4" opacity=".9">
      <rect x="228" y="306" width="60" height="34" rx="17"/>
      <rect x="312" y="306" width="60" height="34" rx="17"/>
      <path d="M288 320 h24"/></g>` : ''}
    ${earring === 'hoop' ? `<g fill="none" stroke="${pal.accent}" stroke-width="4">
      <circle cx="200" cy="358" r="15"/><circle cx="400" cy="358" r="15"/></g>` : ''}
    ${earring === 'stud' ? `<g fill="${pal.accent}">
      <circle cx="201" cy="350" r="6"/><circle cx="399" cy="350" r="6"/></g>` : ''}
    ${earring === 'cuff' ? `<g fill="${pal.accent}">
      <rect x="392" y="330" width="16" height="7" rx="3.5"/></g>` : ''}
  </g>`;
}

function hairStroke(hex) {
  return hex;
}

function jewelry(pal) {
  return `<g>
    <path d="M244 548 q56 72 112 0" fill="none" stroke="${pal.accent}" stroke-width="3.5" opacity=".9"/>
    <circle cx="300" cy="594" r="17" fill="${pal.accent}"/>
    <circle cx="300" cy="594" r="8" fill="${pal.bg2}" opacity=".7"/>
    <circle cx="267" cy="576" r="4.5" fill="${pal.accent}" opacity=".9"/>
    <circle cx="333" cy="576" r="4.5" fill="${pal.accent}" opacity=".9"/>
  </g>`;
}

function portrait({ seed, gender, variant = 1, id = 0 }) {
  const rand = mulberry32(seed * 97 + variant * 31 + 11);
  const pal = PALETTES[(seed + variant * 3) % PALETTES.length];
  const skin = SKINS[(seed * 5 + variant) % SKINS.length];
  const hairColor = HAIRS[(seed + 2) % HAIRS.length];
  const womenStyles = ['afro', 'braids', 'wrap', 'locs', 'bantu', 'short'];
  const menStyles = ['fade', 'short', 'afro', 'locs', 'twists'];
  const styleList = gender === 'Homme' ? menStyles : womenStyles;
  const style = styleList[seed % styleList.length];
  const clothKind = (seed + variant) % 6;
  const bgKind = (seed + variant * 2) % 6;
  const uid = `${id}-${variant}-${seed}`;
  const bg = background(bgKind, uid, pal);
  const clothDef = clothingPattern(clothKind, uid, pal);
  const beard = gender === 'Homme' && seed % 3 === 0;
  const glasses = seed % 11 === 0;
  const earring = gender === 'Homme' ? (seed % 4 === 0 ? 'cuff' : null) : (seed % 2 === 0 ? 'hoop' : 'stud');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 750" width="600" height="750" role="img" aria-label="Portrait illustré">
  <defs>
    ${bg.defs}
    ${clothDef}
    <linearGradient id="shade${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity=".22"/>
    </linearGradient>
    <clipPath id="clothClip${uid}">
      <path d="M108 750 C120 624 192 566 262 545 L300 596 L338 545 C408 566 480 624 492 750 Z"/>
    </clipPath>
  </defs>
  <rect width="600" height="750" fill="${pal.bg}"/>
  ${bg.art}
  <rect x="24" y="24" width="552" height="702" fill="none" stroke="${pal.accent}" stroke-width="1" opacity=".28"/>
  <g>
    ${hairBack(style, hairColor, skin, pal, uid)}
    <path d="M268 410 h64 v118 q-32 24 -64 0z" fill="${skin.base}"/>
    <path d="M268 470 q32 22 64 0 v40 q-32 22 -64 0z" fill="${skin.shadow}" opacity=".35"/>
    <path d="M108 750 C120 624 192 566 262 545 L300 596 L338 545 C408 566 480 624 492 750 Z" fill="url(#cloth${uid})"/>
    <path d="M108 750 C120 624 192 566 262 545 L300 596 L338 545 C408 566 480 624 492 750 Z" fill="url(#shade${uid})"/>
    <path d="M262 545 L300 596 L338 545" fill="none" stroke="${pal.accent}" stroke-width="3" opacity=".75"/>
    <path d="M238 526 q62 34 124 0" fill="none" stroke="${pal.cloth2}" stroke-width="5" opacity=".65" clip-path="url(#clothClip${uid})"/>
    ${jewelry(pal)}
    <ellipse cx="195" cy="354" rx="17" ry="26" fill="${skin.base}"/>
    <ellipse cx="405" cy="354" rx="17" ry="26" fill="${skin.base}"/>
    ${faceFeatures(skin, pal, uid, { beard, glasses, earring })}
    ${hairFront(style, hairColor, skin, pal, uid)}
    <path d="M262 250 q18 -22 38 -8" fill="none" stroke="${pal.accent}" stroke-width="3" opacity=".18"/>
  </g>
</svg>`;
}

export function avatarPathsFor(id) {
  return [1, 2, 3].map((v) => `/avatars/p${id}-${v}.svg`);
}

export function generateAvatars(profiles, { force = false } = {}) {
  fs.mkdirSync(AVATAR_DIR, { recursive: true });
  let created = 0;

  const writes = [];
  for (const p of profiles) {
    for (let v = 1; v <= 3; v++) {
      const file = path.join(AVATAR_DIR, `p${p.id}-${v}.svg`);
      if (force || !fs.existsSync(file)) {
        fs.writeFileSync(
          file,
          portrait({ seed: p.avatarSeed ?? p.id, gender: p.gender, variant: v, id: p.id }),
        );
        created++;
      }
    }
  }

  for (const g of ['Femme', 'Homme', 'Non-binaire']) {
    for (let i = 1; i <= 8; i++) {
      const file = path.join(AVATAR_DIR, `default-${g === 'Femme' ? 'f' : g === 'Homme' ? 'h' : 'n'}-${i}.svg`);
      if (force || !fs.existsSync(file)) {
        fs.writeFileSync(
          file,
          portrait({ seed: 700 + i * 13 + (g === 'Homme' ? 3 : 0), gender: g === 'Non-binaire' ? 'Femme' : g, variant: i % 3 + 1, id: `${g}-${i}` }),
        );
        created++;
      }
    }
  }
  return created;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const demo = Array.from({ length: 80 }, (_, i) => ({
    id: i + 1,
    gender: i % 4 === 0 ? 'Homme' : 'Femme',
    avatarSeed: i + 1,
  }));
  console.log(`Avatars générés : ${generateAvatars(demo, { force: process.argv.includes('--force') })}`);
}
