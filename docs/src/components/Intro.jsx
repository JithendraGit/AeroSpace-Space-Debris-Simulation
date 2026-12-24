import { useEffect, useRef, useState } from 'react';
import { loadRealData } from '../data/realData.js';
import { useSim } from '../state/simulationStore.js';

export default function Intro() {
  const [phase, setPhase] = useState('show');
  const [loaded, setCount] = useState(null);
  const ids = useSim((s) => s.catalogIds);
  const count = loaded && ids ? ids.length : loaded; // same total as the rest of the site
  const done = useRef(false), finishRef = useRef(() => {});

  useEffect(() => {
    document.body.classList.add('intro-active');
    loadRealData().then((d) => setCount(d.debris ? d.debris.length : 0));
    const finish = () => {
      if (done.current) return;
      done.current = true;
      setPhase('fade');
      document.body.classList.remove('intro-active');
      document.body.classList.add('intro-done');
      setTimeout(() => setPhase('gone'), 900);
    };
    finishRef.current = finish;
    const t = setTimeout(finish, 4200);
    return () => clearTimeout(t);
  }, []);

  if (phase === 'gone') return null;
  return (
    <div className={'intro' + (phase === 'fade' ? ' out' : '')} onClick={() => finishRef.current()}>
      <svg className="intro-orbit" viewBox="-120 -120 240 240" aria-hidden="true">
        <ellipse cx="0" cy="0" rx="100" ry="38" className="o1" />
        <ellipse cx="0" cy="0" rx="76" ry="76" className="o2" />
        <ellipse cx="0" cy="0" rx="100" ry="38" className="o3" />
        <circle cx="0" cy="0" r="22" className="earth" />
        <circle cx="100" cy="0" r="3.5" className="sat" />
      </svg>
      <div className="intro-eyebrow">AeroSpace Space Debris Simulation</div>
      <h1 className="intro-title">DEBRIS ATLAS</h1>
      <div className="intro-sub">Real orbits. Real debris. Honest physics.</div>
      <div className="intro-load">
        <div className="intro-bar"><i /></div>
        <small>{count === null ? 'Loading catalog...' : count > 0 ? `${count.toLocaleString()} real tracked objects ready` : 'Demo catalog ready'}</small>
      </div>
      <small className="intro-skip">Click anywhere to skip</small>
    </div>
  );
}
