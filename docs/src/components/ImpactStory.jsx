import { useSim } from '../state/simulationStore.js';

const f = (x, d = 2) => x.toLocaleString(undefined, { maximumSignificantDigits: d });
const kg = (x) => `${f(x, 2)} kg`;
const rho = (h) => 1.225 * Math.exp(-h / 7.2);

function ptAt(pts, h) {
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].h <= h) {
      const a = pts[i - 1], b = pts[i], u = (a.h - h) / ((a.h - b.h) || 1);
      return { v: a.v + (b.v - a.v) * u, g: a.g + (b.g - a.g) * u, flux: a.flux + (b.flux - a.flux) * u, q: a.q + (b.q - a.q) * u };
    }
  }
  return null;
}

export default function ImpactStory() {
  const impact = useSim((s) => s.impact), phase = useSim((s) => s.phase);
  const info = impact?.info, m = impact?.model;
  if (!m || !m.entry) return null;

  const name = info?.real ? `${info.name} (NORAD ${info.norad})` : 'this synthetic object';
  const pts = m.entry.pts, pk = m.peak, P = m.pieces;
  const hasBreak = m.breakupAlt != null && P.length > 1;
  const burns = P.filter((p) => !p.survives).map((p) => p.burnAlt);
  const bmin = burns.length ? Math.round(Math.min(...burns)) : null, bmax = burns.length ? Math.round(Math.max(...burns)) : null;
  const v0 = pts[0].v, qBreak = hasBreak ? ptAt(pts, m.breakupAlt)?.q : null;
  const kind = m.type === 'rocket body'
    ? 'Its thin tank walls heat far faster than the thick steel and titanium fittings.'
    : m.type === 'payload'
      ? 'Solar panels and electronics burn away first; dense steel and titanium parts last longest.'
      : 'The surface of this aluminium fragment melts and is stripped away as glowing droplets.';

  const steps = [
    { t: 'Orbit decay',
      x: `At about 120 km, ${name} is still moving at ${f(v0, 3)} km/s (about ${Math.round(v0 * 3600).toLocaleString()} km/h). The air here is ${Math.round(1.225 / rho(120)).toLocaleString()} times thinner than at sea level, but at this speed even a few molecules start to drag on it. Its ballistic coefficient (${Math.round(m.beta)} kg/m²) decides how long it keeps its speed: a high value is like a dart, a low value like a feather.` },
    { t: 'Heating',
      x: `The air in front cannot get out of the way fast enough, so it is squeezed into a shock wave that heats to thousands of degrees. For this object heating peaks near ${Math.round(pk.heatAlt)} km, where it is slowed by about ${f(pk.decelG, 2)} g and the stagnation-point heating reaches roughly ${f(pk.heatFlux / 1e6, 2)} MW/m² (a relative measure from the Sutton-Graves formula). ${kind}` },
    { t: 'Breakup',
      x: hasBreak
        ? `At ${Math.round(m.breakupAlt)} km the air pressure on it reaches ${f(qBreak ?? 0, 2)} Pa, more than its structure is assumed to survive, and it tears apart into ${P.length} pieces. The largest weighs ${kg(P[0].m)}.`
        : P[0].survives
          ? `It is too compact to break into a swarm. Heating strips its outer layers at about ${Math.round(m.breakupAlt ?? pk.heatAlt)} km, and a core of ${kg(m.survMass)} keeps falling.`
          : `This object is too small or light to break into a swarm. At about ${Math.round(P[0].burnAlt)} km its surface has melted and vaporized and it is gone, leaving only a streak of light like a meteor.` },
    { t: 'Fragments fall',
      x: P.length > 1 || m.nSurv > 0
        ? `Light aluminium and electronics burn up between ${bmin ?? '-'} and ${bmax ?? '-'} km. ${m.nSurv > 0 ? `${m.nSurv} dense steel or titanium piece${m.nSurv > 1 ? 's' : ''} slow down and fall as dark, cooling chunks. Sonic booms can be heard along the path.` : 'No piece is dense enough to survive.'}`
        : 'Nothing is left to fall: the whole object has already burned up.' },
    { t: 'Ground footprint',
      x: m.nSurv > 0
        ? `${m.nSurv} piece${m.nSurv > 1 ? 's' : ''} with ${kg(m.survMass)} in total reach the ground, scattered over about ${Math.round(m.len)} by ${Math.round(m.wid)} km. Heavier pieces land farther along the path because they keep their speed longer.`
        : `Nothing reaches the ground. The footprint shown is the area where debris would land if anything survived.` },
  ];

  const risk = m.nSurv === 0
    ? { big: 'Effectively zero.', small: 'Everything burns up.' }
    : { big: `About 1 in ${m.oneIn ? m.oneIn.toLocaleString() : 'many'}`, small: 'for this single reentry, using world-average population density. NASA guidelines limit uncontrolled reentries to 1 in 10,000 (check the current standard).' };

  return (
    <div className="story">
      <h2>{info?.real ? info.name : 'Synthetic object'}</h2>
      {info?.real && <div className="st-sub">NORAD {info.norad}{info.intl ? ` · COSPAR ${info.intl}` : ''}{info.owner ? ` · Owner ${info.owner}` : ''}</div>}
      <div className="st-sub">{m.type}, {m.material}</div>
      <div className="st-sub">Over {(m.lat * 180 / Math.PI).toFixed(1)}° {m.lat >= 0 ? 'N' : 'S'}, {Math.abs(m.lon * 180 / Math.PI).toFixed(1)}° {m.lon >= 0 ? 'E' : 'W'} (from the simulation); direction of travel is illustrative.</div>

      <div className="st-steps">
        {steps.map((s, i) => (
          <div key={s.t} className={'st-step' + (phase === i ? ' on' : phase > i ? ' done' : '')}>
            <h5>{i + 1}. {s.t}</h5>
            {phase === i && <p>{s.x}</p>}
          </div>
        ))}
      </div>

      <h5 className="st-h">Estimated outcome</h5>
      <table className="st-tab"><tbody>
        <tr><td>Estimated size</td><td>{f(m.size, 2)} m</td></tr>
        <tr><td>Estimated mass</td><td>{kg(m.mass)}</td></tr>
        <tr><td>Ballistic coefficient</td><td>{Math.round(m.beta)} kg/m²</td></tr>
        <tr><td>Entry angle</td><td>{m.entry.gamma0Deg.toFixed(1)}° below horizontal</td></tr>
        <tr><td>Mass that survives</td><td>{m.nSurv ? kg(m.survMass) : '0 kg'}</td></tr>
        <tr><td>Pieces reaching ground</td><td>{m.nSurv}</td></tr>
        <tr><td>Footprint</td><td>{Math.round(m.len)} km by {Math.round(m.wid)} km</td></tr>
        <tr><td>Chance of landing in ocean</td><td>about 71% (world average)</td></tr>
      </tbody></table>

      <div className="st-risk">
        <div>Chance of hurting someone</div>
        <b>{risk.big}</b>
        <small>{risk.small}</small>
      </div>

      <h5 className="st-h">What you are looking at</h5>
      <p className="st-p">
        This is a schematic of one reentry, built from this object's own data: its mass and size estimates, its drag term (B*), its type, and its position on Earth. The Earth below is placed under the object's real position. Time is compressed and distances along the path are shortened. The curved bands are the atmosphere layers, with the air density at each boundary from the model.
      </p>
      <details className="st-p"><summary>Full story of this reentry</summary>
        {steps.map((s) => <p key={s.t}><b>{s.t}.</b> {s.x}</p>)}
      </details>
      <details className="st-p"><summary>Assumptions and limits</summary>
        <ul>
          <li>Illustrative model, not validated against NASA DAS or real reentry data.</li>
          <li>Mass is estimated (from radar size and B*), so it can be off by several times.</li>
          <li>One-dimensional ballistic entry with an exponential atmosphere; entry angle and travel direction are illustrative.</li>
          <li>Breakup pressure thresholds, the dense-piece survival rule and the casualty area are my model choices, not measurements.</li>
          <li>Ocean chance is the world average, not computed for this location.</li>
        </ul>
      </details>
    </div>
  );
}
