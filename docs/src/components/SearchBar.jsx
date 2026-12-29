import { useState } from 'react';
import FindObject from './FindObject.jsx';
import AreaThreat from './AreaThreat.jsx';
import './SearchBar.css';

// One search box, two questions: "which object?" or "what threatens my area?"
export default function SearchBar() {
  const [area, setArea] = useState(false);
  const tabs = (
    <div className="sb-tabs">
      <button className={area ? '' : 'on'} onClick={() => setArea(false)}>Find debris</button>
      <button className={area ? 'on' : ''} onClick={() => setArea(true)}>Threats to my area</button>
    </div>
  );
  return area ? <AreaThreat tabs={tabs} /> : <FindObject tabs={tabs} />;
}
