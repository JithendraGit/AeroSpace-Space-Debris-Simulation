import './AdvancedPanels.css';
import { Fragment } from 'react';
import { useSim } from '../state/simulationStore.js';

const f = (n, d = 1) => n.toLocaleString(undefined, { maximumFractionDigits: d });
const D = 180 / Math.PI;

export default function OrbitalElements() {
  const info = useSim((s) => s.info), el = info && info.elements;
  if (!el) return null;
  const rows = [
    ['Semi-major axis', `${f(el.a)} km`], ['Eccentricity', f(el.e, 4)], ['Inclination', `${f(el.inc * D, 2)}°`],
    ['RAAN', `${f(el.raan * D, 2)}°`], ['Argument of perigee', `${f(el.argp * D, 2)}°`], ['True anomaly', `${f(el.nu * D, 2)}°`],
    ['Orbital period', `${f(el.period / 60, 1)} min`], ['Perigee altitude', `${f(el.rp)} km`],
    ['Apogee altitude', `${f(el.ra)} km`], ['Specific energy', `${f(el.energy, 2)} km²/s²`],
  ];
  return (
    <section className="card ap">
      <h3>Orbital elements</h3>
      <dl className="num">{rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
      <small>Computed from this object's position and velocity right now.</small>
    </section>
  );
}