import './AdvancedPanels.css';
import { useSim } from '../state/simulationStore.js';

const f = (n, d = 0) => n.toLocaleString(undefined, { maximumFractionDigits: d });

export default function ReentryForecast() {
  const { info, forecast, requestForecast } = useSim();
  if (!info || info.dead) return null;
  const running = !!forecast && forecast.running, times = forecast && !forecast.running ? forecast.times : null;
  let body = null;
  if (times) {
    const hit = times.filter((t) => t !== null).sort((a, b) => a - b), days = forecast.horizonDays, bins = new Array(12).fill(0);
    hit.forEach((t) => { bins[Math.min(11, Math.floor((t / days) * 12))]++; });
    const q = (p) => hit[Math.floor(p * (hit.length - 1))], top = Math.max(1, ...bins);
    body = hit.length === 0
      ? <big>No run reentered within {days} days</big>
      : (<>
          <big>{hit.length} of {times.length} runs reentered within {days} days</big>
          <p className="num">Typical reentry: day {f(q(0.5))}. Middle 80% of runs: day {f(q(0.1))} to day {f(q(0.9))}.</p>
          <div className="hist">{bins.map((c, i) => <div key={i} style={{ height: `${(c / top) * 100}%` }} title={`${c} runs`} />)}</div>
        </>);
  }
  return (
    <section className="card fc">
      <h3>Reentry forecast with uncertainty</h3>
      <button disabled={running} onClick={requestForecast}>
        {running ? `Running ${forecast.done} of ${forecast.total}` : 'Predict reentry (30 simulated futures)'}
      </button>
      {body}
      <small>Each run changes the drag area by up to 30% and solar activity from 0.6 to 2 times normal, because neither is known exactly. Bars show how many runs reentered in each 5-day window.</small>
    </section>
  );
}