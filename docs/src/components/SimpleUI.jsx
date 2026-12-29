import { useEffect, useState } from 'react';
import './SimpleUI.css';
import './Polish.css';
import { useSim } from '../state/simulationStore.js';
import { useLayout } from '../state/layoutStore.js';
import { loadRealData } from '../data/realData.js';
import { objectLabel } from '../utils/objectLabel.js';
import ObjectInspector from './ObjectInspector.jsx';
import TiltPanel from './TiltPanel.jsx';
import OrbitalElements from './OrbitalElements.jsx';
import ReentryForecast from './ReentryForecast.jsx';
import SGP4DeltaChart from './SGP4DeltaChart.jsx';
import PerturbationLab from './PerturbationLab.jsx';
import MassLab from './MassLab.jsx';
import IntegratorLab from './IntegratorLab.jsx';
import KesslerPanel from './KesslerPanel.jsx';
import OwnershipDashboard from './OwnershipDashboard.jsx';
import GroundStationTool from './GroundStationTool.jsx';
import TimeControls from './TimeControls.jsx';
import HazardOverlayToggle from './HazardOverlayToggle.jsx';
import ForceModelPanel from './ForceModelPanel.jsx';
import TelemetryPanel from './TelemetryPanel.jsx';

const Time = () => <div className="bar-in"><TimeControls /><HazardOverlayToggle /></div>;
const TOPICS = [
  ['This object', 'Everything about the dot you picked', [['All details', ObjectInspector], ['Orbit shape', OrbitalElements], ['Tilt and path', TiltPanel], ['Reentry forecast', ReentryForecast], ['Check against SGP4', SGP4DeltaChart]]],
  ['Experiments', 'Change something and see what happens', [['What pushes on it', PerturbationLab], ['Change its mass', MassLab], ['Compare math methods', IntegratorLab]]],
  ['Big picture', 'All the debris together', [['Crowded heights', KesslerPanel], ['Who owns it', OwnershipDashboard], ['Ground station', GroundStationTool]]],
  ['Simulation', 'Time, forces and status', [['Time controls', Time], ['Force model', ForceModelPanel], ['Status', TelemetryPanel]]],
];

export default function SimpleUI({ onClassic }) {
  const { selected, info, view, setView, setTour, resetView, startImpact, catalogIds, setSelected, setTrack } = useSim();
  const setZen = useLayout((s) => s.setZen);
  const [open, setOpen] = useState(false), [topic, setTopic] = useState(null), [panel, setPanel] = useState(null);
  const [debris, setDebris] = useState([]), [stamp, setStamp] = useState(null);
  useEffect(() => { loadRealData().then((d) => { setDebris(d.debris || []); setStamp(d.meta?.generatedAt || null); }); }, []);

  const lowest = () => {
    const index = new Map((catalogIds || []).map((id, i) => [id, i]));
    const d = debris.filter((x) => index.has(x.id)).sort((a, b) => a.perigeeKm - b.perigeeKm)[0];
    if (d) { setSelected(index.get(d.id)); setTrack(index.get(d.id)); }
  };
  const close = () => { setOpen(false); setTopic(null); setPanel(null); };
  const picked = selected !== null && info;
  const step = picked ? 1 : 0;
  const Panel = panel?.[1];
  useEffect(() => {                       // Esc closes the Explore menu
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); setTopic(null); setPanel(null); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const incl = picked ? debris.find((d) => d.id === info.norad)?.i : null;
  const maxLat = incl == null ? null : Math.min(incl, 180 - incl);

  return (
    <>
      {view === 'earth' && !open && (
        <section className="su-card su-tile">
          <div className="su-steps">{['1 Pick', '2 Look', '3 See where'].map((t, i) => <span key={t} className={i === step ? 'on' : ''}>{t}</span>)}</div>
          {!picked && (
            <>
              <h2>{catalogIds ? catalogIds.length.toLocaleString() : '...'} pieces tracked</h2>
              <p>Tap a glowing dot or use search.</p>
              <div className="su-key"><span style={{ '--k': '#ff5a2a' }}>Below 300 km</span><span style={{ '--k': '#ffc43a' }}>300 to 600 km</span><span style={{ '--k': '#6ff2ff' }}>Higher</span></div>
              {stamp && <small>Data downloaded {new Date(stamp).toLocaleString()}</small>}
              <button className="su-main" onClick={lowest}>Show one close to falling</button>
            </>
          )}
          {picked && (
            <>
              <h2>{objectLabel(info)}</h2>
              {info.dead ? <p>It has burned up. Pick another dot.</p> : (
                <>
                  <div className="su-stats"><div><b>{Math.round(info.alt)} km</b>high</div><div><b>{info.vel.toFixed(1)} km/s</b>speed</div></div>
                  {maxLat !== null && <small>Its orbit is tilted {incl.toFixed(0)}°, so it never goes closer to a pole than {(90 - maxLat).toFixed(0)}° of latitude (about {Math.round((90 - maxLat) * 111).toLocaleString()} km on the ground).</small>}
                  <button className="su-main" onClick={() => startImpact(info)}>Where could it come down?</button>
                  <button onClick={() => { setOpen(true); setTopic(TOPICS[0]); }}>More about it</button>
                </>
              )}
            </>
          )}
        </section>
      )}

      {open && (
        <section className="su-card su-drawer">
          <div className="su-head">
            {topic && <button onClick={() => (panel ? setPanel(null) : setTopic(null))}>‹ Back</button>}
            <h2>{panel ? panel[0] : topic ? topic[0] : 'Explore'}</h2>
            <button onClick={close} aria-label="Close">×</button>
          </div>
          <div className="su-body">
            {!topic && TOPICS.map((t) => <button key={t[0]} className="su-item" onClick={() => setTopic(t)}><b>{t[0]}</b><small>{t[1]}</small></button>)}
            {!topic && <button onClick={onClassic}>Classic view (all panels)</button>}
            {topic && !panel && topic[2].map((p) => <button key={p[0]} className="su-item" onClick={() => setPanel(p)}><b>{p[0]}</b></button>)}
            {Panel && <Panel />}
          </div>
        </section>
      )}

      <nav className="su-nav">
        <button className={view === 'earth' ? 'on' : ''} onClick={() => setView('earth')}>Earth</button>
        <button className={view === 'solar' ? 'on' : ''} onClick={() => { close(); setView('solar'); }}>Solar system</button>
        <button onClick={() => { close(); setTour(true); }}>Take a tour</button>
        <button className={open ? 'on' : ''} onClick={() => (open ? close() : setOpen(true))}>Explore more</button>
        <button onClick={resetView}>Reset view</button>
        <button onClick={() => setZen(true)}>Hide UI</button>
      </nav>
    </>
  );
}
