import Viewport3D from './components/Viewport3D.jsx';
import ObjectInspector from './components/ObjectInspector.jsx';
import ImpactPanel, { ImpactHUD } from './components/ImpactPanel.jsx';
import TimeControls from './components/TimeControls.jsx';
import HazardOverlayToggle from './components/HazardOverlayToggle.jsx';
import TelemetryPanel from './components/TelemetryPanel.jsx';
import OrbitalElements from './components/OrbitalElements.jsx';
import PerturbationLab from './components/PerturbationLab.jsx';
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
import { useSim } from './state/simulationStore.js';
import MassLab from './components/MassLab.jsx';
import ImpactFacts from './components/ImpactFacts.jsx';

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
        {mode === 'impact' && <ImpactFacts />}
        {mode === 'orbit' && (
          <div className="bar">
            <TimeControls />
            <HazardOverlayToggle />
          </div>
        )}
        <div className={'fade' + (fade ? ' on' : '')} />
      </div>
      {mode === 'impact' ? (
        <ImpactPanel />
      ) : (
        <div className="side">
          <ObjectInspector />
          <OrbitalElements />
          <PerturbationLab />
          <MassLab />
          <ReentryForecast />
          <IntegratorLab />
          <ForceModelPanel />
          <GroundStationTool />
          <SGP4DeltaChart />
          <KesslerPanel />
          <TelemetryPanel />
          <OwnershipDashboard />
        </div>
      )}
      <ChatBot />
    </div>
  );
}