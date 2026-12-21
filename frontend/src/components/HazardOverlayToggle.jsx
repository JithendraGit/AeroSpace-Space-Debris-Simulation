import './HazardOverlayToggle.css';
import { useSim } from '../state/simulationStore.js';
import { useSelection } from '../state/selectionStore.js';

const Box = ({ on, set, text }) => (
  <label><input type="checkbox" checked={on} onChange={set} /> {text}</label>
);

export default function HazardOverlayToggle() {
  const j2 = useSim((s) => s.j2);
  const o = useSelection();
  return (
    <div className="otoggles">
      <Box on={o.showFootprint} set={() => o.toggle('showFootprint')} text="Affected area" />
      <Box on={o.showTrail} set={() => o.toggle('showTrail')} text="Trail" />
      <Box on={j2} set={() => useSim.setState({ j2: !j2 })} text="Earth bulge (J2)" />
      <Box on={o.showStars} set={() => o.toggle('showStars')} text="Stars" />
    </div>
  );
}