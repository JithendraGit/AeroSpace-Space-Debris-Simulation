import { useState } from 'react';
import { useSim } from '../state/simulationStore.js';
import { useLayout, PANELS } from '../state/layoutStore.js';

export default function ViewSwitch() {
  const view = useSim((s) => s.view), setView = useSim((s) => s.setView);
  const mode = useSim((s) => s.mode), setTour = useSim((s) => s.setTour), resetView = useSim((s) => s.resetView);
  const wins = useLayout((s) => s.wins), patch = useLayout((s) => s.patch);
  const preset = useLayout((s) => s.preset), floatAll = useLayout((s) => s.floatAll), resetLayout = useLayout((s) => s.reset);
  const opacity = useLayout((s) => s.opacity), setOpacity = useLayout((s) => s.setOpacity);
  const setZen = useLayout((s) => s.setZen), dockHidden = useLayout((s) => s.dockHidden), setDockHidden = useLayout((s) => s.setDockHidden);
  const [open, setOpen] = useState(false);
  return (
    <div className={'vswitch' + (mode === 'impact' ? ' low' : '')}>
      {mode === 'orbit' && (
        <>
          <button className={view === 'earth' ? 'sel' : ''} onClick={() => setView('earth')}>Earth view</button>
          <button className={view === 'solar' ? 'sel' : ''} onClick={() => setView('solar')}>Solar system</button>
          <button onClick={() => setTour(true)}>Guided tour</button>
        </>
      )}
      <div className="pm">
        <button onClick={() => setOpen((o) => !o)}>Panels</button>
        {open && (
          <div className="pm-menu">
            <div className="pm-row">
              <button onClick={() => preset('Presenter')}>Presenter</button>
              <button onClick={() => preset('Analysis')}>Analysis</button>
              <button onClick={() => preset('Clean')}>Clean</button>
            </div>
            {PANELS.map(([id, title]) => (
              <label key={id}><input type="checkbox" checked={!wins[id]?.hidden} onChange={(e) => patch(id, { hidden: !e.target.checked })} /> {title}</label>
            ))}
            <label className="pm-op">Window opacity
              <input type="range" min="0.35" max="1" step="0.05" value={opacity} onChange={(e) => setOpacity(+e.target.value)} />
            </label>
            <div className="pm-row">
              <button onClick={() => floatAll(PANELS.map((p) => p[0]).filter((id) => id !== 'controls'))}>Float all</button>
              <button onClick={() => setDockHidden(!dockHidden)}>{dockHidden ? 'Show column' : 'Hide column'}</button>
              <button onClick={resetLayout}>Reset layout</button>
            </div>
          </div>
        )}
      </div>
      <button onClick={() => setZen(true)} title="Hide every panel and see space alone (press H to bring it back)">Hide UI</button>
      <button onClick={resetView} title="Fixes a stuck or frozen view">Reset view</button>
    </div>
  );
}
