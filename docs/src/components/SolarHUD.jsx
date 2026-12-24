import { useSim } from '../state/simulationStore.js';
import { EMB, PLANETS, helio } from '../engine/planets.js';

const START = Date.now();
const AU_KM = 149597870.7;
const NAMES = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];

export default function SolarHUD() {
  const view = useSim((s) => s.view), simTime = useSim((s) => s.simTime);
  const scale = useSim((s) => s.solarScale), setScale = useSim((s) => s.setSolarScale);
  const focus = useSim((s) => s.solarFocus), setFocus = useSim((s) => s.setSolarFocus);
  if (view !== 'solar') return null;

  const ms = START + simTime * 1000, T = (ms / 86400000 + 2440587.5 - 2451545.0) / 36525;
  const earth = helio(EMB, T), eau = Math.hypot(earth[0], earth[1], earth[2]);
  let info = null;
  if (focus && focus !== 'Sun') {
    const el = focus === 'Earth' ? EMB : PLANETS.find((p) => p.name === focus)?.el;
    if (el) {
      const p = helio(el, T), au = Math.hypot(p[0], p[1], p[2]), a = el[0][0];
      info = `${focus} is ${au.toFixed(3)} AU from the Sun (${((au * AU_KM) / 1e6).toFixed(0)} million km). Sunlight takes ${((au * 499.0) / 60).toFixed(1)} minutes to arrive. One orbit takes about ${(a ** 1.5).toFixed(a ** 1.5 < 10 ? 2 : 1)} years.`;
    }
  } else if (focus === 'Sun') {
    info = 'The Sun holds 99.8 percent of the Solar System mass. Its surface here is a stylized animation, not real imagery.';
  }

  return (
    <div className="shud">
      <div><b>Simulated date:</b> {new Date(ms).toUTCString().slice(5, 16)}</div>
      <div>Earth is <b>{eau.toFixed(4)} AU</b> ({((eau * AU_KM) / 1e6).toFixed(1)} million km) from the Sun.</div>
      <div className="shud-row">
        <button className={focus === null ? 'sel' : ''} onClick={() => setFocus(null)}>Overview</button>
        {NAMES.map((n) => <button key={n} className={focus === n ? 'sel' : ''} onClick={() => setFocus(n)}>{n}</button>)}
      </div>
      {info && <div className="shud-info">{info}</div>}
      <div style={{ margin: '6px 0' }}>
        <button onClick={() => setScale(scale === 'compressed' ? 'true' : 'compressed')}>
          Distances: {scale === 'compressed' ? 'compressed (fits all planets)' : 'true scale'}
        </button>
      </div>
      <small>
        Orbits and positions come from JPL approximate Keplerian elements (valid 1800 to 2050). Sizes are not to scale. Planet surfaces are painted by code, not real imagery (Earth uses a real texture). Earth position uses the Earth-Moon barycenter, within about 4,700 km of Earth.
      </small>
    </div>
  );
}
