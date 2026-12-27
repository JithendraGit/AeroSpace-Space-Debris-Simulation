import { useEffect, useState } from 'react';
import './ImpactCard.css';
import { useSim } from '../state/simulationStore.js';
import { loadRealData } from '../data/realData.js';
import { objectLabel } from '../utils/objectLabel.js';
import { analysis } from '../chat/objectFacts.js';
import LandingPlace from './LandingPlace.jsx';
import ImpactStory from './ImpactStory.jsx';
import ImpactFacts from './ImpactFacts.jsx';

// Rule-based plan built from this object's own simulation results
function plan({ model, d, near, runs }) {
  const best = runs?.find((r) => r.k === 1);
  const falls = best && best.days !== null;
  const survives = model.nSurv > 0;
  const alt = Math.round((d.perigeeKm + d.apogeeKm) / 2);
  const crowd = `${near} other tracked objects orbit within 25 km of its average height (${alt} km).`;
  const kg = model.survMass.toFixed(1), m = model.size.toFixed(2);
  if (falls && survives) return { tag: 'A · Warn and recover', color: '#ff6b35',
    why: `RK4 brings it down in about ${best.days.toFixed(0)} days, and about ${kg} kg may survive.`,
    steps: [`Send drag updates daily, starting with the area near ${best.place}.`, 'Warn air and sea traffic once the reentry window narrows.', 'Have trained teams recover pieces. Under space law the launching state is liable for damage.'] };
  if (falls) return { tag: 'B · Watch it come down', color: '#4fd8e8',
    why: `RK4 brings it down in about ${best.days.toFixed(0)} days, and the model has it burning up.`,
    steps: ['Keep tracking it to confirm the reentry date.', 'No ground evacuation or cleanup is called for.', 'Use this reentry to check the drag model against what really happens.'] };
  if (survives || model.size >= 1) return { tag: 'C · Priority for removal', color: '#ffb627',
    why: `It is about ${m} m and stays up past 90 days. ${survives ? `About ${kg} kg could survive a later reentry. ` : ''}${crowd}`,
    steps: ['Put it on an active debris removal list (capture and controlled deorbit).', 'Screen it for close approaches with working satellites.', 'Design future spacecraft to burn up fully and to deorbit after their mission.'] };
  if (near >= 50) return { tag: 'D · Crowded orbit: track and avoid', color: '#c9a0ff',
    why: `At about ${m} m it is hard to capture one by one. ${crowd}`,
    steps: ['Include it in collision screening so satellites can dodge.', 'Shield spacecraft that fly through this height.', 'Remove larger objects nearby first, before they break into more fragments.'] };
  return { tag: 'E · Monitor natural decay', color: '#7ee2a8',
    why: `It is about ${m} m in a less crowded band. ${crowd}`,
    steps: ['Recheck its orbit when new data arrives.', 'Let drag lower it; no removal mission is justified by this analysis.'] };
}

function Card() {
  const impact = useSim((s) => s.impact);
  const [cat, setCat] = useState(null), [runs, setRuns] = useState(null);
  useEffect(() => { loadRealData().then(setCat); }, []);
  const { info, model } = impact;
  const d = cat?.debris?.find((x) => x.id === info.norad);
  const mean = (x) => (x.perigeeKm + x.apogeeKm) / 2;
  const near = d ? cat.debris.filter((x) => x.id !== d.id && Math.abs(mean(x) - mean(d)) <= 25).length : 0;
  const p = d ? plan({ model, d, near, runs }) : null;

  if (p) analysis.set(info.norad, { plan: p, runs });

  return (
    <div className="ic">
      <h2>{objectLabel(info)}</h2>
      <section>
        <div className="ic-stats">
          <div><b>{model.size.toFixed(2)} m</b>size (est.)</div>
          <div><b>{model.mass.toFixed(1)} kg</b>mass (est.)</div>
          <div><b>{model.nSurv}</b>pieces survive</div>
        </div>
      </section>
      <LandingPlace onResult={setRuns} />
      <section>
        <h3>What humanity should do</h3>
        {p ? (
          <>
            <span className="ic-tag" style={{ background: p.color }}>{p.tag}</span>
            <p>{p.why}</p>
            <ol>{p.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            <b>If remains reach the ground</b>
            <p>{model.nSurv > 0 ? 'Do not touch them. Keep people back, photograph from a distance, and call local emergency services, who can contact the national space agency.' : 'The model expects none to survive the burn-up and breakup.'}</p>
            {!runs && <small>Category may change when the RK4 run finishes.</small>}
          </>
        ) : <p>Loading analysis...</p>}
      </section>
      <details><summary>Step-by-step story</summary><ImpactStory /></details>
      <details><summary>All numbers</summary><ImpactFacts /></details>
    </div>
  );
}

export default function ImpactCard() {
  const impact = useSim((s) => s.impact);
  return impact ? <Card key={impact.info.norad} /> : null;
}
