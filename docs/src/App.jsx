import Viewport3D from './components/Viewport3D.jsx';
import ObjectInspector from './components/ObjectInspector.jsx';
import { ImpactHUD } from './components/ImpactPanel.jsx';
import ImpactStory from './components/ImpactStory.jsx';
import ImpactFacts from './components/ImpactFacts.jsx';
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
import Intro from './components/Intro.jsx';
import Win from './components/Win.jsx';
import { useSim } from './state/simulationStore.js';

export default function App() {
  const { mode, fade } = useSim();
  return (
    <div className="app">
      <div className="view">
        <Viewport3D />
        <ViewSwitch />
        <SolarHUD />
        <TourBar />
        {mode === 'impact' && <ImpactHUD />}
        {mode === 'orbit' && (
          <Win id="controls" title="Time controls" index={0} noDock
            defaultPos={() => ({ x: 16, y: Math.max(90, window.innerHeight - 100), w: 560 })}>
            <div className="bar bar-in"><TimeControls /><HazardOverlayToggle /></div>
          </Win>
        )}
        <div className={'fade' + (fade ? ' on' : '')} />
      </div>
      {mode === 'impact' ? (
        <div className="side">
          <Win id="impact" title="Impact explanation" index={0} noHide><ImpactStory /></Win>
          <Win id="impactfacts" title="This object's reentry" index={1} noHide><ImpactFacts /></Win>
        </div>
      ) : (
        <div className="side">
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
        </div>
      )}
      <ChatBot />
      <Intro />
    </div>
  );
}
