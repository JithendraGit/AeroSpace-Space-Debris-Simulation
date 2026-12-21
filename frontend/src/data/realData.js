// frontend/src/data/realData.js
// Loads real data from /data/*.json. Returns nulls if missing (caller falls back).
// Vite serves index.html with status 200 for missing public files, so JSON parse must be try/caught.

async function getJson(name) {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

async function load() {
  const [debris, ownership, spaceWeather, meta] = await Promise.all([
    getJson('debris.json'), getJson('ownership.json'),
    getJson('spaceweather.json'), getJson('meta.json'),
  ]);
  const isReal = Array.isArray(debris) && debris.length > 0;
  return { isReal, debris: isReal ? debris : null, ownership, spaceWeather, meta };
}

let cache = null;
export function loadRealData() {
  if (!cache) cache = load();
  return cache;
}