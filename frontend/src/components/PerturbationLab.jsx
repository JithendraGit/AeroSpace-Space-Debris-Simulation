import './AdvancedPanels.css';
import { useSim } from '../state/simulationStore.js';

// Bar length is the logarithm of the push, from 1e-10 to 10 m/s^2.
const pct = (a) => Math.max(0, Math.min(1, (Math.log10(Math.max(a, 1e-12)) + 10) / 11)) * 100;

export default function PerturbationLab() {
  const info = useSim((s) => s.info), rows = info && info.breakdown;
  if (!rows) return null;
  return (
    <section className="card pl">
      <h3>Perturbation lab: what pushes this object</h3>
      {rows.map((r) => (
        <div className="row" key={r.name}>
          <div className="top num"><span>{r.name}</span><span>{r.a.toExponential(1)} m/s²</span></div>
          <div className="track"><div className="fill" style={{ width: `${pct(r.a)}%` }} /></div>
        </div>
      ))}
      <small>Log scale: each step to the right is about 10 times stronger. Sun and Moon pulls are tiny in low orbit but dominate for high orbits.</small>
    </section>
  );
}