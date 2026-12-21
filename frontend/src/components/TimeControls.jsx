import './TimeControls.css';
import { useSim } from '../state/simulationStore.js';

export default function TimeControls() {
  const { paused, setPaused, warp, setWarp } = useSim();
  return (
    <div className="tc">
      <button onClick={() => setPaused(!paused)}>{paused ? 'Play' : 'Pause'}</button>
      <label>Speed{' '}
        <select value={warp} onChange={(e) => setWarp(+e.target.value)}>
          {[1, 60, 600, 3600].map((w) => <option key={w} value={w}>{w}x</option>)}
        </select>
      </label>
    </div>
  );
}