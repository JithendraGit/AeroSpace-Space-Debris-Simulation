import { useSim } from '../state/simulationStore.js';

export default function ViewSwitch() {
  const view = useSim((s) => s.view), setView = useSim((s) => s.setView);
  const mode = useSim((s) => s.mode), setTour = useSim((s) => s.setTour);
  const resetView = useSim((s) => s.resetView);
  return (
    <div className="vswitch">
      {mode === 'orbit' && (
        <>
          <button className={view === 'earth' ? 'sel' : ''} onClick={() => setView('earth')}>Earth view</button>
          <button className={view === 'solar' ? 'sel' : ''} onClick={() => setView('solar')}>Solar system</button>
          <button onClick={() => setTour(true)}>Guided tour</button>
        </>
      )}
      <button onClick={resetView} title="Fixes a stuck or frozen view">Reset view</button>
    </div>
  );
}