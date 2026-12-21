// frontend/src/chat/chatLogic.js  (offline answer engine: no AI, no server)
import { KB, STATUS_LABEL, JUDGE_QUESTIONS } from './knowledge.mjs';
import { SIMPLE } from './knowledgeSimple.mjs';
import { forceRows, lifetime, energy, massEstimates, fmtSci, fmtYears, fmtNum, V_COLLISION } from '../utils/massModel.js';

const MU = 398600.4418, RE = 6378.137;

// ---------- practice questions ----------
const EXTRA_QUESTIONS = [
  { q: 'Does a heavier piece of debris decay faster or slower than a light one? Explain with your model.',
    points: ['Gravity acceleration does not depend on mass', 'Drag and sunlight pressure accelerations scale with area over mass, so a heavier object with the same area is pushed less', 'So heavier or denser objects decay more slowly'] },
  { q: 'How did you estimate the mass of each object, and how much do you trust it?',
    points: ['Size from radar cross-section with an illustrative density formula', 'A second estimate from B* and radar cross-section as a cross-check', 'Estimates can be off by several times, so treat them as order of magnitude'] },
  { q: 'Why does a small fragment matter if it only weighs a few hundred grams?',
    points: ['Collision energy is one half mass times relative speed squared', 'At about 10 kilometers per second each gram carries tens of kilojoules', 'A common breakup criterion of about 40 joules per gram means it could destroy a much heavier satellite'] },
];
export const QUESTIONS = [...JUDGE_QUESTIONS, ...EXTRA_QUESTIONS];
export function nextQuestion(askedList) {
  const pool = QUESTIONS.filter((x) => !askedList.includes(x.q));
  const list = pool.length ? pool : QUESTIONS;
  return list[Math.floor(Math.random() * list.length)];
}

const STOP = new Set(['the', 'and', 'that', 'with', 'this', 'from', 'have', 'about', 'which', 'their', 'because', 'would', 'could', 'there', 'what', 'when', 'where', 'them', 'into', 'than', 'then', 'only', 'also', 'does', 'your', 'such', 'more', 'most', 'each', 'they', 'will', 'were', 'been', 'being', 'some']);
const stems = (t) => [...new Set(t.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)).map((w) => w.slice(0, 5)))];

// Keyword check, not real grading: a point counts as covered if enough of its key words appear.
export function gradeAnswer(answer, points) {
  const a = new Set(stems(answer));
  const hits = points.map((p) => {
    const st = stems(p), m = st.filter((x) => a.has(x)).length;
    return m >= 2 || (st.length > 0 && m / st.length >= 0.4);
  });
  const over = /(beat|better than|more accurate than|outperform)\w*\s+(the\s+)?sgp4|validated against real|\bproved?\b|\bproven\b|100% accurate|perfectly accurate/i.test(answer);
  return { hits, covered: hits.filter(Boolean).length, over, short: answer.trim().split(/\s+/).length < 10 };
}

// ---------- glossary ----------
const GLOSSARY = {
  'argument of perigee': 'The angle, within the orbit plane, from the equator crossing to the perigee.',
  'semi-major axis': 'Half the long diameter of the orbit ellipse. For a circular orbit it is Earth radius plus altitude, and it sets the period.',
  'true anomaly': 'The angle that says where the object is along its orbit, measured from the perigee.',
  'ballistic coefficient': 'Mass divided by drag coefficient times area. High values resist drag; low values decay fast.',
  'sun-synchronous': 'An orbit whose plane turns about one degree per day, keeping a steady angle to the Sun. At these altitudes it needs a retrograde inclination near 98 degrees.',
  perigee: 'The lowest point of an orbit, closest to Earth.',
  apogee: 'The highest point of an orbit, farthest from Earth.',
  inclination: 'The tilt of the orbit plane compared with the equator, in degrees. 90 degrees passes over the poles.',
  eccentricity: 'How stretched an orbit is: 0 is a perfect circle, and values near 1 are very long ellipses.',
  raan: 'Right ascension of the ascending node: the angle, along the equator, to the point where the orbit crosses the equator going north. J2 makes it drift.',
  bstar: 'B*, the SGP4 drag term in TLE and GP data. It combines drag coefficient times area over mass with a reference density, and it also absorbs fitting errors.',
  tle: 'Two-line element set: a compact text format for orbital elements. Newer data uses the OMM or GP formats, which hold the same mean elements.',
  omm: 'Orbit Mean-elements Message: a modern format (CSV, JSON or XML) for the same mean elements a TLE holds. CelesTrak calls it GP data.',
  osculating: 'The orbit an object would follow if all disturbances stopped at one instant. TLE mean elements are not osculating, which is why we start from the SGP4 state.',
  teme: 'True Equator, Mean Equinox: the inertial-like frame SGP4 gives positions in.',
  norad: 'The NORAD catalog number: a unique number for each tracked object.',
  cospar: 'The COSPAR or international designator: launch year, launch number and piece letter, for example 1999-025A.',
  rcs: 'Radar cross-section: how strongly an object reflects radar, in square meters. It roughly tracks size but is not exactly its area.',
  satcat: 'The Satellite Catalog: owner, object type, launch and decay dates for tracked objects.',
  sgp4: 'The standard analytical model used with TLE and GP data to predict where a satellite is.',
  j2: 'The largest correction to Earth gravity, caused by the equatorial bulge. Its value is about 1.08 times 10 to the minus 3.',
  leo: 'Low Earth orbit: roughly up to 2,000 km altitude.',
  kp: 'The Kp index measures geomagnetic disturbance from 0 to 9. Storms heat and expand the upper atmosphere.',
  'f10.7': 'The solar radio flux at 10.7 cm wavelength, a standard measure of solar activity that correlates with upper-atmosphere density.',
  au: 'Astronomical unit: the average Earth-Sun distance, about 149.6 million km.',
  ecliptic: 'The plane of Earth orbit around the Sun, near which the planets lie.',
};
const ALIAS = { 'b*': 'bstar', 'b star': 'bstar', 'semi major axis': 'semi-major axis', 'sun synchronous': 'sun-synchronous', 'sun-sync': 'sun-synchronous', 'f10': 'f10.7' };
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function answerGlossary(s) {
  if (!/(what is|what's|what are|define|meaning|what does|explain|stand for)/.test(s)) return null;
  const keys = [...Object.keys(GLOSSARY), ...Object.keys(ALIAS)].sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (new RegExp(`(^|[^a-z0-9])${esc(key)}([^a-z0-9]|$)`).test(s)) {
      const term = ALIAS[key] || key;
      return `**${term}:** ${GLOSSARY[term]}`;
    }
  }
  return null;
}

// ---------- calculators ----------
function pick(s, re) { const m = s.match(re); return m ? parseFloat(m[1]) : null; }
function answerCalc(s) {
  const alt = pick(s, /(\d+(?:\.\d+)?)\s*(?:km|kilometers?|kilometres?)(?![\/a-z])/);
  if (alt != null && /(speed|velocity|how fast|period|orbit|how long)/.test(s)) {
    const a = RE + alt, v = Math.sqrt(MU / a), T = (2 * Math.PI * Math.sqrt(a ** 3 / MU)) / 60;
    return `For a circular orbit at **${alt} km** altitude: speed about **${v.toFixed(2)} km/s** (${(v * 3600).toFixed(0)} km/h) and period about **${T.toFixed(0)} minutes**.\nFormulas: v = sqrt(mu/r) and T = 2 pi sqrt(r³/mu), with r = Earth radius + altitude and mu = 398,600 km³/s².`;
  }
  const kg = pick(s, /(\d+(?:\.\d+)?)\s*(?:kg|kilograms?)\b/), g = pick(s, /(\d+(?:\.\d+)?)\s*(?:g|grams?)\b/);
  const mass = kg != null ? kg : g != null ? g / 1000 : null;
  if (mass != null && /(energy|kinetic|joule|tnt|collid|collision|impact|hit)/.test(s)) {
    const v = pick(s, /(\d+(?:\.\d+)?)\s*(?:km\/s|km per s(?:econd)?|kilometers? per second)/) ?? V_COLLISION;
    const e = energy(mass, v);
    return `A **${fmtNum(mass)} kg** object closing at **${v} km/s** carries about **${fmtNum(e.mj)} MJ** (about ${fmtNum(e.tntKg)} kg of TNT).\nBy the common breakup rule of thumb (about 40 J per gram of target; verify before citing) that could catastrophically break a target up to about **${fmtNum(e.targetKg)} kg**.\nFormula: E = 1/2 m v².`;
  }
  return null;
}

// ---------- questions about the selected object ----------
const nm = (i) => (i.real ? `${i.name} (NORAD ${i.norad})` : 'This synthetic object');
function answerFromState(s, info) {
  const refers = /\b(this|selected|chosen|current)\s+(object|debris|piece|fragment|satellite|one)\b|\bit\b|\bits\b/.test(s);
  if (!refers) return null;
  const want = {
    mass: /(mass|weigh|heavy)/, size: /(size|how big|diameter|how wide)/, alt: /(altitude|how high)/,
    speed: /(speed|how fast|velocity)/, period: /(period|orbit time|one orbit)/,
    force: /(force|push|pull|strongest|biggest|acceleration)/, life: /(how long|lifetime|stay up|stay in orbit|reenter|re-enter|decay|burn)/,
    who: /(who|owner|country|launch|name|norad|cospar|what is (this|it))/,
  };
  const hit = Object.keys(want).find((k) => want[k].test(s));
  if (!hit) return null;
  if (!info) return 'Click a glowing dot first so I know which object you mean, then ask again.';
  if (info.dead) return `${nm(info)} has already reentered, so there is nothing more to measure.`;
  switch (hit) {
    case 'mass': {
      const e = massEstimates(info);
      return `${nm(info)} has an estimated mass of about **${fmtNum(e.bySize)} kg** (from its size, using an illustrative density, so it could be off by several times).` +
        (e.byBstar ? ` A second estimate from its drag term B* and radar size gives about **${fmtNum(e.byBstar)} kg**.` : '') +
        ' Open the **Mass lab** panel to see how changing the mass changes the forces on it.';
    }
    case 'size': return `${nm(info)} is roughly **${info.size.toFixed(1)} m** across, estimated from its radar cross-section.`;
    case 'alt': return `${nm(info)} is **${Math.round(info.alt)} km** above Earth surface right now.`;
    case 'speed': return `${nm(info)} is moving at **${info.vel.toFixed(2)} km/s** (about ${(info.vel * 3600).toFixed(0)} km/h) relative to the inertial frame.`;
    case 'period': {
      const a = RE + info.alt, T = (2 * Math.PI * Math.sqrt(a ** 3 / MU)) / 60;
      return `At its current altitude, ${nm(info)} takes about **${T.toFixed(0)} minutes** per orbit (circular-orbit approximation).`;
    }
    case 'force': {
      const rows = forceRows(info, 1).sort((a, b) => b.now - a.now);
      const pert = rows.filter((r) => !r.name.startsWith('Earth gravity'));
      return `Forces on ${nm(info)} right now (m/s²):\n` + rows.slice(0, 4).map((r) => `- ${r.name}: ${fmtSci(r.now)}`).join('\n') +
        `\nGravity dominates. The biggest disturbance is **${pert[0]?.name}**.`;
    }
    case 'life': {
      const l = lifetime(info, 1);
      return `Very roughly, ${nm(info)} would stay up **${fmtYears(l.years)}** if today's drag stayed the same. This is an order-of-magnitude scale only: real decay speeds up as the object sinks and depends on solar activity.`;
    }
    default:
      return `${nm(info)}: type ${info.type}` + (info.owner ? `, owner ${info.owner}` : '') + (info.intl ? `, COSPAR ${info.intl}` : '') + (info.launch ? `, launched ${info.launch}` : '') + '.';
  }
}

// ---------- knowledge-base search ----------
const SYN = { weight: 'mass', weigh: 'mass', heavy: 'mass', heavier: 'mass', lighter: 'mass', crash: 'collision', crashes: 'collision', smash: 'collision', hit: 'collision',
  fall: 'reentry', falls: 'reentry', burn: 'reentry', air: 'drag', atmosphere: 'drag', friction: 'drag', flatten: 'j2', accurate: 'accuracy', precise: 'accuracy',
  fake: 'real', synthetic: 'real', 'made up': 'real', numerical: 'integrat', ai: 'ai', junk: 'debris', trash: 'debris' };
const expand = (q) => { let s = q.toLowerCase(); for (const [k, v] of Object.entries(SYN)) if (s.includes(k)) s += ' ' + v; return s; };
function rank(q) {
  const s = expand(q), out = [];
  for (const e of KB) {
    let sc = 0;
    for (const w of e.k) if (s.includes(w)) sc += w.length > 4 ? 2 : 1;
    for (const w of e.title.toLowerCase().split(/\W+/)) if (w.length > 3 && s.includes(w)) sc += 1;
    if (sc > 0) out.push({ e, sc });
  }
  return out.sort((a, b) => b.sc - a.sc);
}
const related = (q, skipId) => rank(q).filter((r) => r.e.id !== skipId).slice(0, 3).map((r) => r.e.title);
const kbText = (e, level) => (level === 'simple' && SIMPLE[e.id] ? SIMPLE[e.id] : e.text);

export function smartAnswer(q, { level = 'technical', info = null, last = null } = {}) {
  const s = q.toLowerCase().trim();

  if (last && /^(simpler|simple|eli5|explain (it )?simply|in simple terms|dumb it down)/.test(s)) {
    const e = KB.find((x) => x.id === last.topic);
    if (e) return { text: SIMPLE[e.id] || e.text, topic: e.id, related: related(last.q, e.id), kind: 'kb' };
  }
  if (last && /^(more|tell me more|go on|continue|elaborate|more detail|and\??)$/.test(s)) {
    const r = rank(last.q).find((x) => x.e.id !== last.topic);
    if (r) return { text: `${kbText(r.e, level)}\n\nStatus: ${STATUS_LABEL[r.e.status]}.`, topic: r.e.id, related: related(last.q, r.e.id), kind: 'kb' };
    return { text: 'That is everything I have offline on this topic. Try one of the related topics below.', topic: last.topic, related: related(last.q, last.topic), kind: 'kb' };
  }

  const st = answerFromState(s, info);
  if (st) return { text: st, topic: null, related: [], kind: 'state' };
  const calc = answerCalc(s);
  if (calc) return { text: calc, topic: null, related: [], kind: 'calc' };
  const gl = answerGlossary(s);
  if (gl) return { text: gl, topic: null, related: [], kind: 'kb' };

  const r = rank(q);
  if (!r.length) {
    return {
      text: 'I do not have an offline answer for that yet. I can answer about: ' + KB.slice(0, 8).map((e) => e.title).join(', ') +
        '.\nYou can also ask about the selected object (mass, speed, forces, lifetime), ask "what is perigee?", or try "orbital speed at 800 km".',
      topic: null, related: [], kind: 'kb',
    };
  }
  const e = r[0].e;
  return { text: `${kbText(e, level)}\n\nStatus: ${STATUS_LABEL[e.status]}.`, topic: e.id, related: related(q, e.id), kind: 'kb' };
}