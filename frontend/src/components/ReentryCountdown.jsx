import './ReentryCountdown.css';
import { useSim } from '../state/simulationStore.js';
import { altitudeColor } from '../utils/colorMaps.js';

const MU = 3.986004418e14;

// Rough drag-decay lifetime: exponential atmosphere, area-to-mass guessed from size.
// This is an estimate, not the C engine result.
function lifetimeDays(altKm, size) {
  const rho = 3e-12 * Math.exp(-(altKm - 400) / 70);
  const a = (6378.137 + altKm) * 1000;
  const dadt = rho * (2.2 / (50 * size)) * Math.sqrt(MU * a);
  return 70000 / dadt / 86400;
}

export default function ReentryCountdown() {
  const info = useSim((s) => s.info);
  if (!info || info.dead) return null;
  const d = lifetimeDays(info.alt, info.size);
  const text = d > 3650 ? 'More than 10 years' : d > 365 ? `About ${(d / 365).toFixed(1)} years` : `About ${Math.round(d)} days`;
  return (
    <section className="card rc">
      <h3>Estimated time until reentry</h3>
      <b className={d < 90 ? 'pulse' : ''} style={{ color: altitudeColor(info.alt) }}>{text}</b>
      <small>Rough estimate from altitude and size. Final values come from the C engine.</small>
    </section>
  );
}