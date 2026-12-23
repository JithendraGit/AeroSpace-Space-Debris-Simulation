import { useEffect, useRef } from 'react';
import { useLayout } from '../state/layoutStore.js';

const SNAP = 14;

export default function Win({ id, title, index = 0, defaultMin = false, defaultPos = null, noDock = false, noHide = false, children }) {
  const w = useLayout((s) => s.wins[id]) || {};
  const patch = useLayout((s) => s.patch), raise = useLayout((s) => s.raise);
  const ref = useRef(null);
  const dp = defaultPos ? defaultPos() : null;
  const float = w.float ?? !!dp, min = w.min ?? defaultMin;

  useEffect(() => {
    if (!float || !ref.current || typeof ResizeObserver === 'undefined') return undefined;
    let timer;
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (ref.current) patch(id, { w: Math.round(ref.current.getBoundingClientRect().width) }); }, 200);
    });
    ro.observe(ref.current);
    return () => { ro.disconnect(); clearTimeout(timer); };
  }, [float, id, patch]);

  if (w.hidden) return null;

  function startDrag(e) {
    if (e.target.closest('button')) return;
    const el = ref.current, r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    let moved = false;
    const move = (ev) => {
      const vw = window.innerWidth, vh = window.innerHeight;
      let x = Math.min(vw - 80, Math.max(-r.width + 80, ev.clientX - dx));
      let y = Math.min(vh - 40, Math.max(0, ev.clientY - dy));
      if (Math.abs(x - 8) < SNAP) x = 8;                                   // snap to the screen edges
      if (Math.abs(x + r.width - (vw - 8)) < SNAP) x = vw - 8 - r.width;
      if (Math.abs(y - 8) < SNAP) y = 8;
      if (Math.abs(y + r.height - (vh - 8)) < SNAP) y = vh - 8 - r.height;
      if (!moved) { moved = true; patch(id, { float: true, w: Math.round(r.width), x, y }); } else patch(id, { x, y });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  }

  function popOut() {
    const r = ref.current.getBoundingClientRect();
    patch(id, { float: true, x: Math.max(8, r.left - 24), y: Math.max(8, r.top + 24), w: Math.round(r.width) });
  }

  const style = float
    ? { position: 'fixed', left: w.x ?? dp?.x ?? 40, top: w.y ?? dp?.y ?? 80, width: w.w ?? dp?.w ?? 340, zIndex: w.z ?? 30, '--i': index }
    : { '--i': index };

  return (
    <div ref={ref} className={'win' + (float ? ' float' : '') + (min ? ' min' : '')} style={style} onPointerDown={() => float && raise(id)}>
      <div className="win-head" onPointerDown={startDrag} onDoubleClick={() => patch(id, { min: !min })}>
        <span className="win-title">{title}</span>
        <span className="win-btns">
          {!float && <button title="Pop out into a floating window" onClick={popOut}>Pop out</button>}
          {float && !noDock && <button title="Dock back into the panel column" onClick={() => patch(id, { float: false })}>Dock</button>}
          <button title={min ? 'Expand' : 'Minimize'} onClick={() => patch(id, { min: !min })}>{min ? '+' : '–'}</button>
          {!noHide && <button title="Hide (bring back from Panels)" onClick={() => patch(id, { hidden: true })}>×</button>}
        </span>
      </div>
      {!min && <div className="win-body">{children}</div>}
    </div>
  );
}
