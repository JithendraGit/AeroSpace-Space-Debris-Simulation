import './AdvancedPanels.css';
import { useSim } from '../state/simulationStore.js';

const ITEMS = [
  ['zonal', 'Earth shape (J2, J3, J4)'], ['drag', 'Atmospheric drag'], ['sun', 'Sun gravity'],
  ['moon', 'Moon gravity'], ['srp', 'Sunlight pressure'],
];

export default function ForceModelPanel() {
  const { flags, setFlag, solar, setSolar } = useSim();
  return (
    <section className="card fm">
      <h3>Force model (switch forces on and off)</h3>
      {ITEMS.map(([k, label]) => (
        <label key={k}><input type="checkbox" checked={flags[k]} onChange={() => setFlag(k)} /> {label}</label>
      ))}
      <label>Solar activity{' '}
        <select value={solar} onChange={(e) => setSolar(+e.target.value)}>
          <option value={0.5}>Low</option><option value={1}>Moderate</option><option value={2}>High</option>
        </select>
      </label>
      <small>Integrator: fourth-order Runge-Kutta. Try turning drag off and watch objects stop reentering.</small>
    </section>
  );
}