import './ImpactPanel.css';
import { useSim } from '../state/simulationStore.js';

const STEPS = ['Orbit decay', 'Heating', 'Breakup', 'Fragments fall', 'Ground footprint'];
const TEXT = [
  'Atmospheric drag has slowly lowered the orbit. At about 120 km the object meets enough air to start slowing down. It is moving near 7.8 km/s, about 28,000 km/h.',
  'Air in front of the object is squeezed and heats to thousands of degrees. The surface glows and starts to melt and strip away. People on the ground may see a bright moving light.',
  'Around 78 km (a common modeling assumption), the forces on the object tear it into many pieces.',
  'The pieces slow down quickly. Light pieces burn up completely. Dense, heavy pieces such as steel or titanium parts can survive. Sonic booms can be heard along the path.',
  'Surviving pieces land inside a long, narrow strip. About 71% of Earth is ocean, so pieces most likely land in water.',
];
const PEOPLE = {
  tiny: 'This object is small. It burns up completely high in the sky. Someone looking up might see a brief streak of light. Nothing reaches the ground, so there is no danger to people.',
  small: 'Almost all of this object burns up. In rare cases a few small pieces reach the ground. The chance that one hits a person is extremely small.',
  large: 'Large objects have heavy, dense parts such as tanks, engines and structural beams that can survive heating. Pieces that reach the ground can damage property and, rarely, hurt people. Most land in the ocean or empty land. Airspace authorities can issue warnings so aircraft avoid a predicted debris path.',
};
const f = (n, d = 0) => n.toLocaleString(undefined, { maximumFractionDigits: d });

export function ImpactHUD() {
  const { phase, telemetry, replay, backToOrbit } = useSim();
  return (
    <>
      <div className="ihud">
        <ol className="steps">
          {STEPS.map((s, i) => <li key={s} className={i === phase ? 'active' : i < phase ? 'done' : ''}>{s}</li>)}
        </ol>
        <div className="tel num">
          <span>Altitude <b>{telemetry.alt} km</b></span>
          <span>Speed <b>{telemetry.speed} km/s</b></span>
        </div>
        <div className="btns">
          <button onClick={replay}>Replay</button>
          <button onClick={backToOrbit}>Back to orbit</button>
        </div>
      </div>
      <div className="ilegend">
        <div><i style={{ background: '#4fd8e8' }} /> 120 km: air starts to slow the object</div>
        <div><i style={{ background: '#ffb627' }} /> 78 km: typical breakup height</div>
        <div><i style={{ background: '#ff6b35' }} /> 11 km: airliner cruising height</div>
        <small>Schematic view. One large grid square is 100 km. Animation time is compressed.</small>
      </div>
    </>
  );
}

export default function ImpactPanel() {
  const { impact, phase } = useSim();
  if (!impact) return null;
  const m = impact.model;
  const risk = m.oneIn ? `About 1 in ${f(m.oneIn)}` : 'Effectively zero. Everything burns up.';
  const limit = !m.oneIn ? '' : m.ec > 1e-4
    ? 'This is higher than the 1 in 10,000 guideline space agencies use for reentry events.'
    : 'This is below the 1 in 10,000 guideline space agencies use for reentry events.';
  return (
    <aside className="ipanel">
      <h2>Impact of debris #{m.id}</h2>
      <h3>{STEPS[phase]}</h3>
      <p>{TEXT[phase]}</p>

      <h3>Estimated outcome</h3>
      <dl className="num">
        <dt>Estimated size</dt><dd>{f(m.size, 1)} m</dd>
        <dt>Estimated mass</dt><dd>{f(m.mass)} kg</dd>
        <dt>Mass that survives</dt><dd>{f(m.survMass)} kg</dd>
        <dt>Pieces reaching ground</dt><dd>{f(m.nSurv)}</dd>
        <dt>Footprint</dt><dd>{f(m.len)} km by {f(m.wid)} km</dd>
        <dt>Chance of landing in ocean</dt><dd>about 71%</dd>
      </dl>

      <div className="risk">
        Chance of hurting someone
        <b>{risk}</b>
        <span>{limit}</span>
      </div>

      <h3>What this means for people</h3>
      <p>{PEOPLE[m.sizeClass]}</p>

      <details>
        <summary>Assumptions and limits</summary>
        <ul>
          <li>Size is estimated. Mass is 50 times the size cubed, in kg.</li>
          <li>Surviving share of mass: 0% for small objects, 10% for medium, 25% for large. Real large spacecraft often fall in the 10 to 40% range.</li>
          <li>Each surviving piece is about 10 kg with about 0.7 m² of danger area, spread over the world average of 16 people per km².</li>
          <li>Breakup height, footprint length and width are illustrative formulas. The footprint width is drawn wider than scale so it is visible.</li>
          <li>These numbers will be replaced by C-engine output and real catalog data.</li>
        </ul>
      </details>
    </aside>
  );
}