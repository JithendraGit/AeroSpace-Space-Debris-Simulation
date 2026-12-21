import { useSim } from '../state/simulationStore.js';
import { EMB, helio } from '../engine/planets.js';

const START = Date.now();
const AU_KM = 149597870.7;

export default function SolarHUD() {
  const view = useSim((s) => s.view), simTime = useSim((s) => s.simTime);
  const scale = useSim((s) => s.solarScale), setScale = useSim((s) => s.setSolarScale);
  if (view !== 'solar') return null;
  const ms = START + simTime * 1000, T = (ms / 86400000 + 2440587.5 - 2451545.0) / 36525;
  const p = helio(EMB, T), au = Math.hypot(p[0], p[1], p[2]);
  return (
    <div className="shud">
      <div><b>Simulated date:</b> {new Date(ms).toUTCString().slice(5, 16)}</div>
      <div>Earth is <b>{au.toFixed(4)} AU</b> ({((au * AU_KM) / 1e6).toFixed(1)} million km) from the Sun.</div>
      <div style={{ margin: '6px 0' }}>
        <button onClick={() => setScale(scale === 'compressed' ? 'true' : 'compressed')}>
          Distances: {scale === 'compressed' ? 'compressed (fits all planets)' : 'true scale'}
        </button>
      </div>
      <small>
        Orbits and positions come from JPL approximate Keplerian elements (valid 1800 to 2050). Planet and Sun sizes are not to scale. Earth position uses the Earth-Moon barycenter, which is within about 4,700 km of Earth.
      </small>
    </div>
  );
}