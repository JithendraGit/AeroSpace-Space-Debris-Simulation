import { useEffect, useState } from 'react';
import { useSim } from '../state/simulationStore.js';
import { loadRealData } from '../data/realData.js';
import { axisShown, showAxis } from '../scene/AxisOverlay.js';

const RE = 6378.137, MU = 398600.4418, J2 = 1.08263e-3;

export default function TiltPanel() {
  const info = useSim((s) => s.info), selected = useSim((s) => s.selected);
  const [debris, setDebris] = useState([]), [on, setOn] = useState(axisShown());
  useEffect(() => { loadRealData().then((d) => setDebris(d.debris || [])); }, []);
  const d = selected !== null && info ? debris.find((x) => x.id === info.norad) : null;
  let body = <p>Pick a dot to see how tilt shapes its path.</p>;
  if (d) {
    const a = RE + (d.perigeeKm + d.apogeeKm) / 2, e = (d.apogeeKm - d.perigeeKm) / (2 * a);
    const maxLat = Math.min(d.i, 180 - d.i);
    // How fast Earth's equatorial bulge (J2) swivels the orbit, in degrees per day
    const drift = -1.5 * Math.sqrt(MU / a ** 3) * J2 * (RE / (a * (1 - e * e))) ** 2 * Math.cos(d.i * Math.PI / 180) * 86400 * 180 / Math.PI;
    body = (
      <>
        <p><b>Orbit tilt: {d.i.toFixed(1)}°</b><br />It can fly over places up to {maxLat.toFixed(0)}° north or south.</p>
        <p><b>Orbit swivel: {Math.abs(drift).toFixed(2)}° per day {drift > 0 ? 'eastward' : 'westward'}</b><br />Earth's bulge slowly turns the orbit, which changes where it passes.</p>
      </>
    );
  }
  return (
    <div>
      {body}
      <button onClick={() => { showAxis(!on); setOn(!on); }}>{on ? 'Hide' : 'Show'} Earth's axis</button>
    </div>
  );
}
