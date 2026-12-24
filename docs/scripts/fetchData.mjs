// scripts/fetchData.mjs
// Downloads REAL debris data and writes frontend/public/data/*.json
// Run from anywhere:  node scripts/fetchData.mjs
// Respects CelesTrak policy: CSV, gzip (automatic), cache 2 h, abort on any non-200.

import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CACHE = path.join(__dirname, '.cache');
const OUT = path.join(ROOT, 'public', 'data');

const CT_MAX_AGE = 2 * 3600 * 1000;   // CelesTrak updates GP every 2 h
const SW_MAX_AGE = 1 * 3600 * 1000;
const DELAY_MS = 3000;                // be polite between CelesTrak requests
const FORCE = process.argv.includes('--force');

const GP_BASE = 'https://celestrak.org/NORAD/elements/gp.php';
const SC_BASE = 'https://celestrak.org/satcat/records.php';
const SWPC = 'https://services.swpc.noaa.gov/json/';

const MU = 398600.4418;       // km^3/s^2
const RE = 6378.137;          // km
const RHO0 = 0.15696615;      // kg/(m^2 * Earth radius): SGP4 B* reference density

const SOURCES = [
  { key: 'fengyun-1c', label: 'FENGYUN 1C debris (2007 ASAT test)',
    gp: 'GROUP=fengyun-1c-debris', sc: 'GROUP=fengyun-1c-debris' },
  { key: 'iridium-33', label: 'IRIDIUM 33 debris (2009 collision)',
    gp: 'GROUP=iridium-33-debris', sc: 'GROUP=iridium-33-debris' },
  { key: 'cosmos-2251', label: 'COSMOS 2251 debris (2009 collision)',
    gp: 'GROUP=cosmos-2251-debris', sc: 'GROUP=cosmos-2251-debris' },
  { key: 'cosmos-1408', label: 'COSMOS 1408 debris (2021 ASAT test)',
    gp: 'NAME=' + encodeURIComponent('COSMOS 1408 DEB'),
    sc: 'NAME=' + encodeURIComponent('COSMOS 1408 DEB') + '&ONORBIT=1', optional: true },
  { key: 'new-debris', label: 'Debris cataloged in the last 30 days', optional: true,
    gp: 'GROUP=last-30-days', sc: null, only: / DEB\b/ },
  { key: 'decaying', label: 'Potential decays (18 SDS list)',
    gp: 'SPECIAL=DECAYING', sc: null },   // SATCAT has no SPECIAL=DECAYING query
];

const OWNER_NAMES = {
  US: 'United States', CIS: 'Russia / ex-USSR', PRC: 'China', FR: 'France',
  JPN: 'Japan', IND: 'India', UK: 'United Kingdom', ESA: 'European Space Agency',
  GER: 'Germany', CA: 'Canada',
};

// ---------- helpers ----------
let lastCtRequest = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(+v) ? null : +v);

async function fetchCached(key, url, maxAge, { polite = false } = {}) {
  await mkdir(CACHE, { recursive: true });
  const file = path.join(CACHE, key.replace(/[^a-z0-9_-]/gi, '_') + '.txt');
  if (!FORCE) {
    try {
      const st = await stat(file);
      if (Date.now() - st.mtimeMs < maxAge) {
        console.log(`  cache  ${key}`);
        return { text: await readFile(file, 'utf8'), fetchedAt: st.mtime.toISOString(), fromCache: true, url };
      }
    } catch { /* no cache yet */ }
  }
  if (polite) {
    const wait = lastCtRequest + DELAY_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCtRequest = Date.now();
  }
  console.log(`  fetch  ${url}`);
  const res = await fetch(url, { headers: { 'User-Agent': 'ISEF-debris-sim/1.0 (student research)' } });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`HTTP ${res.status} for ${url}\n${body}\nStopping (CelesTrak policy: do not retry non-200).`);
  }
  const text = await res.text();
  await writeFile(file, text);
  return { text, fetchedAt: new Date().toISOString(), fromCache: false, url };
}

function parseCsv(text) {
  const rows = []; let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function csvToObjects(text, required, label) {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  if (rows.length < 1) throw new Error(`${label}: empty response`);
  const header = rows[0].map((h) => h.trim());
  for (const col of required) {
    if (!header.includes(col)) {
      throw new Error(`${label}: missing column ${col}. Header was: ${header.join(',')}\nFirst 200 chars: ${text.slice(0, 200)}`);
    }
  }
  return rows.slice(1)
    .filter((r) => r.length === header.length)
    .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

const GP_REQUIRED = ['OBJECT_NAME', 'NORAD_CAT_ID', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY',
  'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY',
  'BSTAR', 'MEAN_MOTION_DOT', 'MEAN_MOTION_DDOT'];
const SC_REQUIRED = ['NORAD_CAT_ID', 'OBJECT_TYPE', 'OWNER'];

// ---------- CelesTrak ----------
async function buildDebris(meta) {
  const byId = new Map();
  for (const src of SOURCES) {
    console.log(`\n[${src.key}] ${src.label}`);
    try {
    const gp = await fetchCached(`gp_${src.key}`, `${GP_BASE}?${src.gp}&FORMAT=CSV`, CT_MAX_AGE, { polite: true });
    const gpRows = csvToObjects(gp.text, GP_REQUIRED, `GP ${src.key}`);
    meta.sources.push({ key: src.key, kind: 'GP', url: gp.url, fetchedAt: gp.fetchedAt, fromCache: gp.fromCache, rows: gpRows.length });

    let scMap = new Map();
    if (src.sc) {
      const sc = await fetchCached(`sc_${src.key}`, `${SC_BASE}?${src.sc}&FORMAT=CSV`, CT_MAX_AGE, { polite: true });
      const scRows = csvToObjects(sc.text, SC_REQUIRED, `SATCAT ${src.key}`);
      scMap = new Map(scRows.map((r) => [+r.NORAD_CAT_ID, r]));
      meta.sources.push({ key: src.key, kind: 'SATCAT', url: sc.url, fetchedAt: sc.fetchedAt, fromCache: sc.fromCache, rows: scRows.length });
    }

    for (const r of gpRows) {
      const id = +r.NORAD_CAT_ID;
      if (byId.has(id)) { if (src.key === 'decaying') byId.get(id).decaying = true; continue; }
      const n = num(r.MEAN_MOTION), e = num(r.ECCENTRICITY);
      if (n === null || e === null || n <= 0) continue;
      if (src.only && !src.only.test(r.OBJECT_NAME)) continue;
      const a = Math.cbrt(MU / Math.pow((n * 2 * Math.PI) / 86400, 2));  // km, from mean motion
      const bstar = num(r.BSTAR);
      const s = scMap.get(id);
      byId.set(id, {
        id, name: r.OBJECT_NAME, intl: r.OBJECT_ID || null, group: src.key, decaying: src.key === 'decaying',
        epoch: r.EPOCH, n, e,
        i: num(r.INCLINATION), raan: num(r.RA_OF_ASC_NODE), argp: num(r.ARG_OF_PERICENTER), M: num(r.MEAN_ANOMALY),
        bstar, ndot: num(r.MEAN_MOTION_DOT), nddot: num(r.MEAN_MOTION_DDOT),
        // mean-element estimates (approximate, not osculating):
        perigeeKm: +(a * (1 - e) - RE).toFixed(1),
        apogeeKm: +(a * (1 + e) - RE).toFixed(1),
        // Cd*A/m [m^2/kg] from B* = (rho0/2) * Cd*A/m. B* also absorbs fit error -> rough.
        cdAm: bstar !== null && bstar > 0 ? +((2 * bstar) / RHO0).toFixed(5) : null,
        type: s?.OBJECT_TYPE ?? (src.only ? 'DEB' : null), owner: s?.OWNER ?? null, rcs: num(s?.RCS),
        launch: s?.LAUNCH_DATE || null, decay: s?.DECAY_DATE || null,
      });
    }
    } catch (err) {
      if (!src.optional) throw err; // an empty optional list must not stop the daily update
      console.log(`  skipped ${src.key}: ${err.message.split('\n')[0]}`);
    }
  }
  return [...byId.values()];
}

function buildOwnership(debris) {
  const m = new Map();
  for (const d of debris) {
    if (!d.owner) continue;
    const o = m.get(d.owner) ?? { owner: d.owner, name: OWNER_NAMES[d.owner] ?? d.owner, count: 0, groups: {} };
    o.count++; o.groups[d.group] = (o.groups[d.group] ?? 0) + 1;
    m.set(d.owner, o);
  }
  return {
    note: 'Owner = SATCAT owner of each tracked debris piece in these events (parent-object state), not blame and not all debris on orbit.',
    total: debris.filter((d) => d.owner).length,
    byOwner: [...m.values()].sort((a, b) => b.count - a.count),
  };
}

// ---------- NOAA SWPC (field names unverified -> tolerant) ----------
const pick = (obj, keys) => { for (const k of keys) { const v = num(obj?.[k]); if (v !== null) return v; } return null; };

async function buildSpaceWeather(meta) {
  const sw = { source: SWPC, fetchedAt: new Date().toISOString(), f107: null, kp: null, f107Series: [], kpSeries: [], notes: [] };
  try {
    const f = await fetchCached('swpc_f107', SWPC + 'f107_cm_flux.json', SW_MAX_AGE);
    const arr = JSON.parse(f.text);
    sw.notes.push('f107 keys: ' + Object.keys(arr[0] ?? {}).join(','));
    const pts = arr.map((o) => ({ t: o.time_tag ?? o.date ?? null, v: pick(o, ['flux', 'f107', 'value']) }))
      .filter((p) => p.t && p.v !== null).sort((a, b) => (a.t < b.t ? -1 : 1));
    sw.f107Series = pts.slice(-30);
    sw.f107 = pts.length ? pts[pts.length - 1] : null;
    meta.sources.push({ key: 'swpc-f107', kind: 'NOAA', url: f.url, fetchedAt: f.fetchedAt, fromCache: f.fromCache, rows: arr.length });
  } catch (err) { sw.notes.push('F10.7 failed: ' + err.message); }
  try {
    const k = await fetchCached('swpc_kp', SWPC + 'planetary_k_index_1m.json', SW_MAX_AGE);
    const arr = JSON.parse(k.text);
    sw.notes.push('kp keys: ' + Object.keys(arr[0] ?? {}).join(','));
    const pts = arr.map((o) => ({ t: o.time_tag ?? null, v: pick(o, ['estimated_kp', 'kp_index', 'kp']) }))
      .filter((p) => p.t && p.v !== null).sort((a, b) => (a.t < b.t ? -1 : 1));
    const step = Math.max(1, Math.floor(pts.length / 24));
    sw.kpSeries = pts.filter((_, i) => i % step === 0).slice(-24);
    sw.kp = pts.length ? pts[pts.length - 1] : null;
    meta.sources.push({ key: 'swpc-kp', kind: 'NOAA', url: k.url, fetchedAt: k.fetchedAt, fromCache: k.fromCache, rows: arr.length });
  } catch (err) { sw.notes.push('Kp failed: ' + err.message); }
  return sw;
}

// ---------- main ----------
async function main() {
  await mkdir(OUT, { recursive: true });
  const meta = { generatedAt: new Date().toISOString(), node: process.version, sources: [] };
  const debris = await buildDebris(meta);
  const ownership = buildOwnership(debris);
  console.log('\n[space weather]');
  const spaceWeather = await buildSpaceWeather(meta);

  const w = (name, obj) => writeFile(path.join(OUT, name), JSON.stringify(obj));
  await w('debris.json', debris);
  await w('ownership.json', ownership);
  await w('spaceweather.json', spaceWeather);
  await w('meta.json', meta);

  console.log(`\nDONE: ${debris.length} real objects -> ${OUT}`);
  console.log(`Owners: ${ownership.byOwner.slice(0, 5).map((o) => `${o.owner}=${o.count}`).join(', ')}`);
  console.log(`F10.7: ${spaceWeather.f107?.v ?? 'n/a'}  Kp: ${spaceWeather.kp?.v ?? 'n/a'}`);
  spaceWeather.notes.forEach((n) => console.log('  note:', n));
}

main().catch((err) => { console.error('\nFAILED:', err.message); process.exit(1); });