import { useState } from 'react';
import { useSim } from '../state/simulationStore.js';
import { forceRows, ballistic, lifetime, energy, massEstimates, fmtSci, fmtYears, fmtNum, V_COLLISION } from '../utils/massModel.js';

export default function MassLab() {
  const info = useSim((s) => s.info);
  const [p, setP] = useState(0);

  if (!info || info.dead || info.am === undefined) {
    return (
      <section className="card">
        <h3>Mass lab</h3>
        <small>Select a debris object to see its mass and how mass changes the forces on it.</small>
      </section>
    );
  }

  const k = 10 ** p, m = info.mass * k;
  const est = massEstimates(info);
  const rows = forceRows(info, k).sort((a, b) => b.now - a.now);
  const bc = ballistic(info, k), bc1 = ballistic(info, 1);
  const life = lifetime(info, k), life1 = lifetime(info, 1);
  const en = energy(m);
  const td = { padding: '2px 4px' };

  return (
    <section className="card">
      <h3>Mass lab</h3>
      <div style={{ fontSize: 13, lineHeight: 1.5 }}>
        <div><b>Mass from size:</b> {fmtNum(info.mass)} kg (illustrative density)</div>
        <div>
          <b>Mass from B* and radar size:</b>{' '}
          {est.byBstar ? `${fmtNum(est.byBstar)} kg (${fmtNum(est.byBstar / info.mass)}x the first)` : 'not available for this object'}
        </div>
      </div>
      <small>Two independent estimates, and they can differ by several times. Masses are not in public catalogs.</small>

      <div style={{ marginTop: 10, fontSize: 13 }}>
        What if its mass were <b>{k.toFixed(2)}x</b> (same size and shape)?
        <input type="range" min="-1" max="1" step="0.05" value={p} onChange={(e) => setP(+e.target.value)} style={{ width: '100%' }} />
        Mass used below: <b>{fmtNum(m)} kg</b>
      </div>

      <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse', marginTop: 8 }}>
        <thead>
          <tr style={{ textAlign: 'left', opacity: 0.7 }}><th style={td}>Push on the object (m/s²)</th><th style={td}>Now</th><th style={td}>At {k.toFixed(2)}x</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} style={{ color: r.scales ? '#FFB627' : undefined }}>
              <td style={td}>{r.name}</td><td style={td}>{fmtSci(r.now)}</td><td style={td}>{fmtSci(r.withK)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>
        Amber rows depend on mass: drag and sunlight push on the surface, so acceleration is force divided by mass. Gravity, the J2 bulge and the Sun and Moon tides give every mass the same acceleration.
      </small>

      <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.55 }}>
        <div><b>Ballistic coefficient:</b> {fmtNum(bc1.bc)} kg/m² now, {fmtNum(bc.bc)} at {k.toFixed(2)}x (higher resists drag)</div>
        <div><b>Rough orbital lifetime from today's drag:</b> {fmtYears(life1.years)} now, {fmtYears(life.years)} at {k.toFixed(2)}x</div>
        <div>
          <b>Collision energy</b> at an assumed {V_COLLISION} km/s closing speed: {fmtNum(en.mj)} MJ (about {fmtNum(en.tntKg)} kg of TNT).
          By the common breakup rule of thumb (about 40 J per gram of target) it could catastrophically break a satellite up to about <b>{fmtNum(en.targetKg)} kg</b>.
        </div>
      </div>
      <small>
        Honest limits: the absolute masses are estimates, so treat them as order of magnitude. The scaling (what changes and by how much when mass changes) is exact for this model. The lifetime is a rough scale only: real decay accelerates as the object sinks into denser air and depends on solar activity. The impact view starts from this same mass estimate.
      </small>
    </section>
  );
}