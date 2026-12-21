import { useEffect, useState } from 'react';
import './OwnershipDashboard.css';
import { loadRealData } from '../data/realData.js';
import fallback from '../data/debrisMetadata.json';

export default function OwnershipDashboard() {
  const [own, setOwn] = useState(null);
  useEffect(() => {
    let on = true;
    loadRealData().then((d) => { if (on) setOwn(d.ownership); });
    return () => { on = false; };
  }, []);

  const real = !!(own && own.byOwner && own.byOwner.length);
  const rows = real ? own.byOwner.slice(0, 8).map((o) => ({ name: o.name, count: o.count })) : fallback.byCountry;
  const max = Math.max(...rows.map((c) => c.count));

  return (
    <section className="card ow">
      <h3>Debris by country of origin</h3>
      {rows.map((c) => (
        <div className="row num" key={c.name}>
          <span>{c.name}</span>
          <div className="bar2" style={{ width: `${(c.count / max) * 100}%` }} />
          <span>{c.count}</span>
        </div>
      ))}
      <small>
        {real
          ? `Real CelesTrak SATCAT, ${own.total} tracked pieces from four named events (FENGYUN 1C, IRIDIUM 33, COSMOS 2251, COSMOS 1408). Country = owner of the parent object, not blame, and not all debris in orbit.`
          : 'Sample numbers (data files not found).'}
      </small>
    </section>
  );
}