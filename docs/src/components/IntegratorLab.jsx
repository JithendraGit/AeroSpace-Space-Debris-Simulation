import './AdvancedPanels.css';
import { useEffect, useRef } from 'react';
import { useSim } from '../state/simulationStore.js';

const SERIES = [['euler', '#FF6B35', 'Euler'], ['rk2', '#FFB627', 'Midpoint (RK2)'], ['rk4', '#4FD8E8', 'RK4']];

export default function IntegratorLab() {
  const compare = useSim((s) => s.compare), sel = useSim((s) => s.selected), ref = useRef();
  const ok = !!compare && compare.id === sel;
  useEffect(() => {
    const c = ref.current; if (!c || !ok) return;
    const w = (c.width = c.clientWidth * 2), h = (c.height = 300), x = c.getContext('2d');
    const lo = -6, hi = 5, n = compare.hours.length;
    const Y = (v) => h - 20 - ((Math.log10(Math.min(Math.max(v, 1e-6), 1e5)) - lo) / (hi - lo)) * (h - 40);
    const X = (i) => 20 + (i / (n - 1)) * (w - 40);
    x.clearRect(0, 0, w, h); x.font = '22px sans-serif'; x.lineWidth = 2;
    [[1e-3, '1 m'], [1, '1 km'], [1e3, '1000 km']].forEach(([v, label]) => {
      x.strokeStyle = '#1f2b4d'; x.fillStyle = '#7C8AA5'; x.beginPath(); x.moveTo(20, Y(v)); x.lineTo(w - 20, Y(v)); x.stroke(); x.fillText(label, 24, Y(v) - 6);
    });
    SERIES.forEach(([k, col]) => {
      x.strokeStyle = col; x.lineWidth = 4; x.beginPath();
      compare[k].forEach((v, i) => (i ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v))));
      x.stroke();
    });
  }, [compare, ok]);
  if (sel === null) return null;
  return (
    <section className="card il">
      <h3>Integrator lab: why RK4</h3>
      {ok ? <canvas ref={ref} /> : <small>Computing.</small>}
      <div className="legend">{SERIES.map(([k, col, name]) => <span key={k}><i style={{ background: col }} />{name}</span>)}</div>
      <small>Position error of three methods over 3 orbits, using the same 60 s step. The reference is RK4 with a 2 s step. Time runs left to right.</small>
    </section>
  );
}