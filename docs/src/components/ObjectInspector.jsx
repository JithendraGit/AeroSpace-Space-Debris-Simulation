import './ObjectInspector.css';
import { useSim } from '../state/simulationStore.js';
import { objectLabel, objectSubtitle } from '../utils/objectLabel.js';

const RE = 6378.137;
const f = (n, d = 1) => n.toLocaleString(undefined, { maximumFractionDigits: d });
const wrap = (r) => ((((r + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
const deg = (r) => f((r * 180) / Math.PI, 2);

export default function ObjectInspector() {
  const { selected, info, simTime, reentered, startImpact } = useSim();

  if (selected === null) {
    return (
      <aside className="insp">
        <h2>Select a debris object</h2>
        <p>Click any glowing dot around Earth to see the patch of Earth that object can affect.</p>
        <p>Elapsed time: {f(simTime / 3600, 2)} h. Objects that have burned up: {reentered}.</p>
      </aside>
    );
  }
  if (!info) return <aside className="insp"><h2>Loading object</h2><p>Loading.</p></aside>;
  if (info.dead) {
    return (
      <aside className="insp">
        <h2>{objectLabel(info)}</h2>
        <p className="hot">This object has reentered and burned up.</p>
        <p>Click another point to inspect it.</p>
      </aside>
    );
  }
  const cap = 2 * Math.PI * RE * RE * (1 - Math.cos(info.horizon));
  return (
    <aside className="insp">
      <h2>{objectLabel(info)}</h2>
      <p>{objectSubtitle(info)}</p>
      <p>{info.type}, about {f(info.size, 1)} m, about {f(info.mass)} kg (size and mass are estimates)</p>
      <dl>
        <dt>Altitude</dt><dd className={info.alt < 500 ? 'hot' : ''}>{f(info.alt)} km</dd>
        <dt>Speed</dt><dd>{f(info.vel, 2)} km/s</dd>
        <dt>Latitude</dt><dd>{deg(info.lat)}°</dd>
        <dt>Longitude</dt><dd>{deg(wrap(info.lon))}°</dd>
      </dl>
      <div className="area">
        Area it can affect right now
        <b>{f(cap, 0)} km²</b>
        Radius {f(RE * info.horizon, 0)} km around the point below it (orange ring)
      </div>
      <button className="explain" onClick={() => startImpact(info)}>Explain impacts</button>
    </aside>
  );
}