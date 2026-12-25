import { useEffect, useState } from 'react';
import ImpactCard from './components/ImpactCard.jsx';
import SimpleUI from './components/SimpleUI.jsx';
import Viewport3D from './components/Viewport3D.jsx';
import ObjectInspector from './components/ObjectInspector.jsx';
import { ImpactHUD } from './components/ImpactPanel.jsx';
import ImpactStory from './components/ImpactStory.jsx';
import LandingPlace from './components/LandingPlace.jsx';
import ImpactFacts from './components/ImpactFacts.jsx';
import ImpactCallout from './components/ImpactCallout.jsx';
import TimeControls from './components/TimeControls.jsx';
import HazardOverlayToggle from './components/HazardOverlayToggle.jsx';
import TelemetryPanel from './components/TelemetryPanel.jsx';
import OrbitalElements from './components/OrbitalElements.jsx';
import PerturbationLab from './components/PerturbationLab.jsx';
import MassLab from './components/MassLab.jsx';
import ReentryForecast from './components/ReentryForecast.jsx';
import IntegratorLab from './components/IntegratorLab.jsx';
import ForceModelPanel from './components/ForceModelPanel.jsx';
import GroundStationTool from './components/GroundStationTool.jsx';
import SGP4DeltaChart from './components/SGP4DeltaChart.jsx';
import KesslerPanel from './components/KesslerPanel.jsx';
import OwnershipDashboard from './components/OwnershipDashboard.jsx';
import ChatBot from './components/ChatBot.jsx';
import ViewSwitch from './components/ViewSwitch.jsx';
import SolarHUD from './components/SolarHUD.jsx';
import TourBar from './components/TourBar.jsx';
import FindObject from './components/FindObject.jsx';
import Intro from './components/Intro.jsx';
import Win from './components/Win.jsx';
import { useSim } from './state/simulationStore.js';
import { useLayout } from './state/layoutStore.js';

const ORBIT_IDS = ['inspector', 'elements', 'forces', 'mass', 'forecast', 'integrators', 'model', 'ground', 'sgp4', 'kessler', 'telemetry', 'ownership'];

export default function App() {
  const { mode, fade } = useSim();
  const wins = useLayout((s) => s.wins), dockW = useLayout((s) => s.dockW), dockHidden = useLayout((s) => s.dockHidden);
  const zen = useLayout((s) => s.zen), opacity = useLayout((s) => s.opacity);
  const setZen = useLayout((s) => s.setZen), setDockW = useLayout((s) => s.setDockW), setDockHidden = useLayout((s) => s.setDockHidden);
  const floatAll = useLayout((s) => s.floatAll);

  const [classic, setClassic] = useState(false);   // false = the simple screen
  const simple = !classic && mode !== 'impact';
  const ids = mode === 'impact' ? ['impact', 'impactfacts'] : ORBIT_IDS;
  const docked = ids.filter((id) => !wins[id]?.hidden && !wins[id]?.float).length;
  const cols = simple || zen || dockHidden || docked === 0 ? 0 : dockW;   // the whole column disappears when nothing is docked in it

  useEffect(() => { document.body.classList.toggle('zen', zen); }, [zen]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest && e.target.closest('input, textarea, select')) return;
      if (e.key === 'h' || e.key === 'H') setZen(!useLayout.getState().zen);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setZen]);

  function startResize(e) {
    const move = (ev) => setDockW(Math.min(720, Math.max(260, window.innerWidth - ev.clientX)));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  }

  return (
    <div className={'app' + (simple ? ' simple' : '')} style={{ gridTemplateColumns: simple ? '1fr' : `1fr ${cols}px`, '--win-a': opacity }}>
      <div className="view">
        <Viewport3D />
        {classic && <ViewSwitch />}
        {simple && mode === 'orbit' && <SimpleUI onClassic={() => setClassic(true)} />}
        {classic && mode === 'orbit' && <button className="su-classic" onClick={() => setClassic(false)}>Simple view</button>}
        <FindObject />
        <SolarHUD />
        {mode === 'orbit' && <TourBar />}
        {mode === 'impact' && <ImpactHUD />}
        {mode === 'impact' && <ImpactCallout />}
        {classic && mode === 'orbit' && (
          <Win id="controls" title="Time controls" index={0} noDock
            defaultPos={() => ({ x: 16, y: Math.max(90, window.innerHeight - 100), w: 560 })}>
            <div className="bar bar-in"><TimeControls /><HazardOverlayToggle /></div>
          </Win>
        )}
        <div className={'fade' + (fade ? ' on' : '')} />
      </div>

      {!simple && <div className="side">
        <div className="dock-grip" onPointerDown={startResize} title="Drag to resize the panel column" />
        <div className="dock-bar">
          <span>Panels</span>
          <button onClick={() => floatAll(ids)} title="Pull every panel out into a floating window">Float all</button>
          <button onClick={() => setDockHidden(true)} title="Collapse this column">Collapse</button>
        </div>
        {mode === 'impact' && !classic ? <ImpactCard /> : mode === 'impact' ? (
          <>
            <Win id="impact" title="Impact explanation" index={0} noHide><LandingPlace /><ImpactStory /></Win>
            <Win id="impactfacts" title="Live reentry data" index={1} noHide><ImpactFacts /></Win>
          </>
        ) : (
          <>
            <Win id="inspector" title="Selected object" index={1}><ObjectInspector /></Win>
            <Win id="elements" title="Orbital elements" index={2}><OrbitalElements /></Win>
            <Win id="forces" title="Perturbation lab" index={3}><PerturbationLab /></Win>
            <Win id="mass" title="Mass lab" index={4}><MassLab /></Win>
            <Win id="forecast" title="Reentry forecast" index={5} defaultMin><ReentryForecast /></Win>
            <Win id="integrators" title="Integrator lab" index={6} defaultMin><IntegratorLab /></Win>
            <Win id="model" title="Force model" index={7} defaultMin><ForceModelPanel /></Win>
            <Win id="ground" title="Ground station" index={8} defaultMin><GroundStationTool /></Win>
            <Win id="sgp4" title="SGP4 comparison" index={9}><SGP4DeltaChart /></Win>
            <Win id="kessler" title="Debris density" index={10} defaultMin><KesslerPanel /></Win>
            <Win id="telemetry" title="Telemetry" index={11} defaultMin><TelemetryPanel /></Win>
            <Win id="ownership" title="Ownership" index={12} defaultMin><OwnershipDashboard /></Win>
          </>
        )}
      </div>}

      {!simple && dockHidden && !zen && <button className="dock-tab" onClick={() => setDockHidden(false)}>Panels</button>}
      {zen && <button className="zen-btn" onClick={() => setZen(false)}>Show UI (H)</button>}
      <ChatBot />
      <Intro />
    </div>
  );
}
