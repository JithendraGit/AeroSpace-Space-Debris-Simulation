import { useState } from 'react';
import { useSim } from '../state/simulationStore.js';
import { useLayout, PANELS } from '../state/layoutStore.js';

export default function ViewSwitch() {
  const view = useSim((s) => s.view), setView = useSim((s) => s.setView);
  const mode = useSim((s) => s.mode), setTour = useSim((s) => s.setTour), resetView = useSim((s) => s.resetView);
  const wins = useLayout((s) => s.wins), patch = useLayout((s) => s.patch);
  const setAllHidden = useLayout((s) => s.setAllHidden), resetLayout = useLayout((s) => s.reset);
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
            {PANELS.map(([id, title]) => (
              <label key={id}>
                <input type="checkbox" checked={!wins[id]?.hidden} onChange={(e) => patch(id, { hidden: !e.target.checked })} /> {title}
              </label>
            ))}
            <div className="pm-row">
              <button onClick={() => setAllHidden(true)}>Hide all</button>
              <button onClick={() => setAllHidden(false)}>Show all</button>
              <button onClick={resetLayout}>Reset layout</button>
            </div>
          </div>
        )}
      </div>
      <button onClick={resetView} title="Fixes a stuck or frozen view">Reset view</button>
    </div>
  );
}
