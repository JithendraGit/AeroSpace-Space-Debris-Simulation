import './TelemetryPanel.css';
import './AdvancedPanels.css';
import { useSim } from '../state/simulationStore.js';

export default function TelemetryPanel() {
  const { simTime, warp, paused, reentered, events, catalogIds } = useSim();
  const d = Math.floor(simTime / 86400), h = Math.floor((simTime % 86400) / 3600);
  return (
    <section className="card tel2">
      <h3>Simulation</h3>
      <dl className="num">
        <dt>Elapsed</dt><dd>{d} d {h} h</dd>
        <dt>Speed</dt><dd>{warp}x{paused ? ' (paused)' : ''}</dd>
        <dt>Objects tracked</dt><dd>{catalogIds ? catalogIds.length.toLocaleString() : '...'}</dd>
        <dt>Burned up</dt><dd>{reentered}</dd>
      </dl>
      {events.length > 0 && (
        <>
          <h3 style={{ marginTop: 12 }}>Latest reentries</h3>
          <ul className="evl num">
            {events.map((e) => <li key={e.id}><span>#{e.id}</span><span>{e.lat.toFixed(1)}°, {e.lon.toFixed(1)}°</span></li>)}
          </ul>
        </>
      )}
    </section>
  );
}