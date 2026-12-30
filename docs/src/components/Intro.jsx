import { useEffect, useRef, useState } from 'react';
import { loadRealData } from '../data/realData.js';
import { useSim } from '../state/simulationStore.js';
import './Intro.css';

export default function Intro() {
  const [phase, setPhase] = useState('show');
  const [data, setData] = useState(null), [shown, setShown] = useState(0);
  const ids = useSim((s) => s.catalogIds);
  const total = data ? (ids ? ids.length : data.debris?.length || 0) : null;   // same total as the rest of the site
  const ready = data !== null && !!ids;
  const done = useRef(false);

  const enter = () => {
    if (done.current) return;
    done.current = true;
    setPhase('out');
    document.body.classList.remove('intro-active');
    document.body.classList.add('intro-done');
    setTimeout(() => setPhase('gone'), 1300);
  };

  useEffect(() => {
    document.body.classList.add('intro-active');
    loadRealData().then(setData);
    const stuck = setTimeout(enter, 20000);          // never trap the visitor if something fails to load
    return () => clearTimeout(stuck);
  }, []);
  useEffect(() => { if (!ready) return undefined; const t = setTimeout(enter, 9000); return () => clearTimeout(t); }, [ready]);
  useEffect(() => {                                  // count up to the number of tracked objects
    if (!total) return undefined;
    let frame, start;
    const step = (now) => {
      start ??= now;
      const k = Math.min(1, (now - start) / 1600);
      setShown(Math.round(total * (1 - (1 - k) ** 3)));
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [total]);

  if (phase === 'gone') return null;
  const stamp = data?.meta?.generatedAt;
  return (
    <div className={'opening' + (phase === 'out' ? ' out' : '')} onClick={() => ready && enter()}>
      <header>
        <div className="op-eyebrow">AeroSpace Space Debris Simulation</div>
        <h1>DEBRIS ATLAS</h1>
        <p>Real orbits. Real debris. See what passes over you.</p>
      </header>
      <footer>
        <div className="op-stats">
          <div><b>{total === null ? '...' : shown.toLocaleString()}</b>objects tracked</div>
          <div><b>RK4</b>reentry modelling</div>
          <div><b>{stamp ? new Date(stamp).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '...'}</b>data downloaded</div>
        </div>
        <div className="op-action">
          {ready ? <button onClick={enter}>Start exploring</button> : <div className="op-load"><i />Preparing the sky...</div>}
        </div>
      </footer>
    </div>
  );
}
