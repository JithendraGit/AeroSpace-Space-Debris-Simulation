import { mkdir, writeFile } from 'node:fs/promises';
const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
await mkdir('public/data', { recursive: true });
for (const [file, out] of [
  ['ne_50m_admin_0_countries.geojson', 'countries.json'],
  ['ne_50m_admin_1_states_provinces.geojson', 'states.json'],
]) {
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  await writeFile(`public/data/${out}`, await res.text());
  console.log('saved', out);
}
