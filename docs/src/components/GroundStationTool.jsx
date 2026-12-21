import './GroundStationTool.css';
import stations from '../data/groundStations.json';
import { useSim } from '../state/simulationStore.js';
import { haversineKm, rad, RE_KM } from '../utils/coordinateTransforms.js';

export default function GroundStationTool() {
  const info = useSim((s) => s.info);
  if (!info || info.dead) return null;
  const reach = RE_KM * info.horizon;
  const rows = stations
    .map((s) => ({ ...s, d: haversineKm(info.lat, info.lon, rad(s.lat), rad(s.lon)) }))
    .sort((a, b) => a.d - b.d);
  return (
    <section className="card gs">
      <h3>Ground sites in this object's view</h3>
      <ul className="num">
        {rows.map((r) => (
          <li key={r.name} className={r.d < reach ? 'in' : ''}>
            <span>{r.name}</span>
            <span>{r.d < reach ? 'In view' : `${Math.round(r.d).toLocaleString()} km away`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}