import { useEffect, useState } from 'react';
import { useSim } from '../state/simulationStore.js';

const STEPS = [
  { title: 'Real objects, real orbits', run: (s) => { s.setView('earth'); s.setSelected(null); },
    text: 'Every dot is a real catalogued piece of debris from four breakup events. Its starting position comes from live CelesTrak data run through SGP4.' },
  { title: 'Pick one object', run: (s) => { s.setView('earth'); s.setSelected(7); },
    text: 'Selecting a dot shows its real name and NORAD number, its orbit, and the patch of Earth it can affect right now (the orange ring).' },
  { title: 'What pushes it around', run: () => {},
    text: 'Scroll the right panel to the Perturbation lab. It compares gravity, the J2 bulge, drag, the Sun, the Moon and sunlight pressure on this object.' },
  { title: 'Our model against SGP4', run: () => {},
    text: 'In the SGP4 panel press Run comparison. It shows how our RK4 differs from SGP4 as forces are added. This is a difference between two models, not an error against truth.' },
  { title: 'Where Earth sits', run: (s) => s.setView('solar'),
    text: 'The Solar system view draws real planet orbits from JPL elements. Earth is the highlighted dot. Try the distance toggle: true scale shows how empty space is.' },
  { title: 'Honest limits', run: (s) => s.setView('earth'),
    text: 'The atmosphere is a simple table, area and mass are estimated, the impact numbers are illustrative, and the website physics is not yet cross-checked against the C engine.' },
];

export default function TourBar() {
  const tour = useSim((s) => s.tour), setTour = useSim((s) => s.setTour);
  const [i, setI] = useState(0);
  useEffect(() => { if (tour) { setI(0); STEPS[0].run(useSim.getState()); } }, [tour]);
  if (!tour) return null;
  const go = (n) => { const k = Math.max(0, Math.min(STEPS.length - 1, n)); setI(k); STEPS[k].run(useSim.getState()); };
  const st = STEPS[i];
  return (
    <div className="tour">
      <small>Step {i + 1} of {STEPS.length}</small>
      <h4>{st.title}</h4>
      <p>{st.text}</p>
      <div className="tour-btns">
        <button onClick={() => go(i - 1)} disabled={i === 0}>Back</button>
        <button onClick={() => go(i + 1)} disabled={i === STEPS.length - 1}>Next</button>
        <button onClick={() => setTour(false)}>Exit</button>
      </div>
    </div>
  );
}