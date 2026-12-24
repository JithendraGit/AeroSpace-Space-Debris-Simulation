import { useEffect, useState } from 'react';
import { useSim } from '../state/simulationStore.js';

const f = (x, d = 2) => x.toLocaleString(undefined, { maximumSignificantDigits: d });
const sci = (x) => x.toExponential(1);
const rho = (h) => 1.225 * Math.exp(-h / 7.2);
const ORDER = ['entry', 'heating', 'event', 'fall', 'ground'];
const tntPerKg = (v) => (0.5 * (v * 1000) ** 2) / 1e6 / 4.184;

function ptAt(pts, h) {
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].h <= h) {
      const a = pts[i - 1], b = pts[i], u = (a.h - h) / ((a.h - b.h) || 1);
      return { v: a.v + (b.v - a.v) * u, g: a.g + (b.g - a.g) * u, flux: a.flux + (b.flux - a.flux) * u, q: a.q + (b.q - a.q) * u };
    }
  }
  return null;
}

function build(key, m, info) {
  const pts = m.entry.pts, pk = m.peak, P = m.pieces;
  const hasBreak = m.breakupAlt != null && P.length > 1;
  const v0 = pts[0].v, atPk = ptAt(pts, pk.heatAlt) || pts[0];
  const burns = P.filter((p) => !p.survives).map((p) => p.burnAlt);
  const bmin = burns.length ? Math.round(Math.min(...burns)) : null, bmax = burns.length ? Math.round(Math.max(...burns)) : null;
  const name = info?.real ? info.name : 'This object';

  if (key === 'entry') return {
    title: 'Entering the atmosphere', chip: '120 km',
    text: `${name} is moving at ${f(v0, 3)} km/s, about Mach ${Math.round(v0 / 0.343)} (compared with the speed of sound at sea level). The air here is ${Math.round(1.225 / rho(120)).toLocaleString()} times thinner than at the ground, so almost nothing happens yet.`,
    stats: [['Speed', `${f(v0, 3)} km/s (${Math.round(v0 * 3600).toLocaleString()} km/h)`], ['Air density', `${sci(rho(120))} kg/m³`],
      ['Ballistic coefficient', `${Math.round(m.beta)} kg/m²`], ['Entry angle', `${m.entry.gamma0Deg.toFixed(1)}° below horizontal`], ['Estimated mass', `${f(m.mass, 2)} kg`]],
    why: 'Drag grows with the square of speed, so even a few air molecules matter at 7 to 8 km/s. A high ballistic coefficient (dense and compact) keeps its speed and goes deeper. A low one (light and flat) slows down high up.',
  };
  if (key === 'heating') return {
    title: 'Peak heating', chip: `${Math.round(pk.heatAlt)} km`,
    text: `The air in front cannot get out of the way fast enough, so it is squeezed into a shock wave that heats to thousands of degrees. That hot layer, not rubbing friction, is what heats ${name}.`,
    stats: [['Altitude', `${Math.round(pk.heatAlt)} km`], ['Speed', `${f(atPk.v, 3)} km/s`], ['Heating', `${f(pk.heatFlux / 1e6, 2)} MW/m² (relative)`],
      ['Slowing', `${f(pk.decelG, 2)} g`], ['Air pressure on it', `${f(atPk.q, 2)} Pa`], ['Energy per kg', `${f((0.5 * (atPk.v * 1000) ** 2) / 1e6, 3)} MJ, like ${f(tntPerKg(atPk.v), 2)} kg of TNT`]],
    why: 'All of that motion energy has to go somewhere. Aluminium melts near 660 °C, steel near 1,450 °C and titanium near 1,670 °C, so dense steel and titanium parts survive more often than aluminium and electronics.',
  };
  if (key === 'event') {
    const bq = hasBreak ? ptAt(pts, m.breakupAlt) : null;
    const burnA = Math.round(P[0].burnAlt ?? pk.heatAlt - 4);
    return hasBreak ? {
      title: 'Breakup', chip: `${Math.round(m.breakupAlt)} km`,
      text: `The air pressure on ${name} reaches ${f(bq?.q ?? 0, 2)} Pa, more than its structure is assumed to survive. Joints fail and tanks burst, and it tears apart into ${P.length} pieces.`,
      stats: [['Altitude', `${Math.round(m.breakupAlt)} km`], ['Air pressure on it', `${f(bq?.q ?? 0, 2)} Pa`], ['Pieces', `${P.length}`], ['Largest piece', `${f(P[0].m, 2)} kg`], ['Speed', `${f(bq?.v ?? v0, 3)} km/s`]],
      why: 'Spacecraft are built for launch loads, not for a hot, fast airstream hitting them sideways while they tumble. Once one panel or tank fails, the rest follows within seconds.',
    } : P[0].survives ? {
      title: 'Heat strips the surface', chip: `${Math.round(m.breakupAlt ?? pk.heatAlt)} km`,
      text: `${name} is too compact to break into a swarm. Heating strips its outer layers away and a core keeps falling.`,
      stats: [['Altitude', `${Math.round(m.breakupAlt ?? pk.heatAlt)} km`], ['Mass that survives', `${f(m.survMass, 2)} kg of ${f(m.mass, 2)} kg`]],
      why: 'Compact, dense objects have little surface for their mass, so they lose material slowly. That is why a small steel part can survive where a large light panel cannot.',
    } : {
      title: 'Burn-up', chip: `${burnA} km`,
      text: `${name} is too small or light to break into a swarm. Its surface melts and vaporizes and it is gone, leaving only a streak of light like a meteor.`,
      stats: [['Altitude', `${burnA} km`], ['Estimated mass', `${f(m.mass, 2)} kg`], ['Ballistic coefficient', `${Math.round(m.beta)} kg/m²`]],
      why: 'Meteors are the same physics: a small object hitting the upper atmosphere at several km/s cannot shed the heat fast enough, so it ablates (melts and is blown away as droplets).',
    };
  }
  if (key === 'fall') return {
    title: 'Pieces fall: who survives?', chip: `${P.length} piece${P.length === 1 ? '' : 's'}`,
    text: `Light aluminium and electronics burn up. ${m.nSurv > 0 ? `${m.nSurv} dense steel or titanium piece${m.nSurv > 1 ? 's' : ''} slow down and keep falling as dark, cooling chunks.` : 'No piece is dense enough to survive.'} Sonic booms can be heard along the path.`,
    stats: [['Burning up', burns.length ? `${burns.length} pieces between ${bmin} and ${bmax} km` : 'none'], ['Surviving', `${m.nSurv}`], ['Mass that survives', `${f(m.survMass, 2)} kg`]],
    why: 'Each piece has its own ballistic coefficient. Heavy, compact pieces keep their speed and sink deeper before they heat up; light, flat ones slow down high and are heated for longer.',
  };
  return {
    title: 'Ground footprint', chip: `${Math.round(m.len)} x ${Math.round(m.wid)} km`,
    text: m.nSurv > 0
      ? `${m.nSurv} piece${m.nSurv > 1 ? 's' : ''} with ${f(m.survMass, 2)} kg in total reach the ground, spread over this area. Heavier pieces land farther along the path because they keep their speed longer.`
      : 'Nothing reaches the ground. The footprint is the area where debris would land if anything survived.',
    stats: [['Footprint', `${Math.round(m.len)} km by ${Math.round(m.wid)} km`], ['Pieces on the ground', `${m.nSurv}`], ['Chance of landing in ocean', 'about 71% (world average)'],
      ['Chance of hurting someone', m.nSurv === 0 ? 'effectively zero' : `about 1 in ${m.oneIn ? m.oneIn.toLocaleString() : 'many'}`]],
    why: 'Real reentry predictions use this idea: they give a long, thin landing zone, not a point, because pieces with different ballistic coefficients separate along the path.',
  };
}

export default function ImpactCallout() {
  const mode = useSim((s) => s.mode), key = useSim((s) => s.impactChapter), impact = useSim((s) => s.impact);
  const auto = useSim((s) => s.impactAuto), speed = useSim((s) => s.impactSpeed), noPause = useSim((s) => s.impactNoPause);
  const resume = useSim((s) => s.impactResume), setAuto = useSim((s) => s.setImpactAuto);
  const setSpeed = useSim((s) => s.setImpactSpeed), setNoPause = useSim((s) => s.setImpactNoPause);
  const [count, setCount] = useState(0);

  useEffect(() => {
    setCount(0);
    if (!key || !auto) return undefined;
    const id = setInterval(() => setCount((c) => c + 0.1), 100);
    return () => clearInterval(id);
  }, [key, auto]);
  useEffect(() => { if (key && auto && count >= 8) resume(); }, [count, key, auto, resume]);

  if (mode !== 'impact') return null;
  const m = impact?.model;
  if (!m?.entry) return null;
  const idx = ORDER.indexOf(key);
  const c = key ? build(key, m, impact.info) : null;

  return (
    <div className="icall-wrap">
      <div className="icall-ctl">
        {[0.5, 1, 2].map((s) => <button key={s} className={speed === s ? 'sel' : ''} onClick={() => setSpeed(s)}>{s}x</button>)}
        <label><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Auto-continue</label>
        <label><input type="checkbox" checked={noPause} onChange={(e) => setNoPause(e.target.checked)} /> No pauses</label>
      </div>
      {c && (
        <div className="icall">
          <div className="icall-dots">{ORDER.map((k, i) => <i key={k} className={i === idx ? 'on' : i < idx ? 'done' : ''} />)}<small>Moment {idx + 1} of 5</small></div>
          <div className="icall-head"><h3>{c.title}</h3><span className="icall-chip">{c.chip}</span></div>
          <p>{c.text}</p>
          <table className="st-tab"><tbody>{c.stats.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody></table>
          <div className="icall-why"><b>Why?</b> {c.why}</div>
          <div className="icall-btns">
            <button className="go" onClick={resume}>Continue</button>
            {auto && <div className="icall-bar"><i style={{ width: `${Math.min(100, (count / 8) * 100)}%` }} /></div>}
          </div>
          <small>Illustrative model; numbers come from this object's own estimated entry.</small>
        </div>
      )}
    </div>
  );
}
