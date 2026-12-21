import './Viewport3D.css';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { SceneManager } from '../scene/SceneManager.js';
import { SUN } from '../scene/EarthMesh.js';
import { EngineBridge } from '../engine/EngineBridge.js';
import { useSim } from '../state/simulationStore.js';
import { useSelection } from '../state/selectionStore.js';

const N = 3000;

export default function Viewport3D() {
  const ref = useRef();
  useEffect(() => {
    const st = useSim, opt = useSelection;
    let raf, last = performance.now(), busy = false, prevMode = 'orbit', prevReplay = 0, prevForecast = 0, prevFlags = null, prevSolar = null;

    const syncVis = () => {
      const s = st.getState(), o = opt.getState(), live = !!s.info && !s.info.dead;
      sm.foot.visible = live && o.showFootprint;
      sm.trail.visible = live && o.showTrail;
      sm.stars.visible = o.showStars;
      sm.bulge.visible = s.j2;
      sm.earth.setJ2(s.j2);
    };

    const sm = new SceneManager(ref.current, N, (i) => {
      if (st.getState().mode !== 'orbit') return;
      st.getState().setSelected(i);
      sm.debris.material.uniforms.sel.value = i ?? -1;
      sm.trail.reset();
      if (i !== null) { eng.track(i); eng.compare(i); }
    });

    const eng = new EngineBridge((d) => {
      busy = false;
      sm.debris.update(d.buf);
      sm.earth.rotation.y = d.gmst;
      sm.foot.rotation.y = d.gmst;
      SUN.set(d.sun[0], d.sun[1], d.sun[2]); // real Sun direction lights the globe
      const sel = st.getState().selected;
      const info = d.info && d.info.id === sel ? d.info : null;
      if (info && !info.dead) { sm.foot.setRing(info.lat, info.lon, info.horizon); sm.trail.push(d.buf, info.id); }
      st.setState({ simTime: d.t, reentered: d.reentered, events: d.events, info });
    }, (d) => sm.foot.setTrack(d.pts), (r) => {
      if (r.kind === 'compare') st.setState({ compare: r.data });
      else if (r.kind === 'progress') st.setState({ forecast: { running: true, done: r.data.done, total: r.data.total } });
      else if (r.kind === 'mc') st.setState({ forecast: { running: false, times: r.data.times, horizonDays: r.data.horizonDays } });
    });

    const s0 = st.getState(); eng.config(s0.flags, s0.solar); prevFlags = s0.flags; prevSolar = s0.solar;

    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const s = st.getState();
      if (!s.paused && s.mode === 'orbit' && !busy) { busy = true; eng.tick(dt * s.warp, s.selected); }
      sm.render();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const unsubSim = st.subscribe((s) => {
      syncVis();
      if (s.flags !== prevFlags || s.solar !== prevSolar) { prevFlags = s.flags; prevSolar = s.solar; eng.config(s.flags, s.solar); }
      if (s.forecastKey !== prevForecast) { prevForecast = s.forecastKey; if (s.selected !== null) eng.forecast(s.selected); }
      if (s.replayKey !== prevReplay) { prevReplay = s.replayKey; sm.impact.restart(); }
      if (s.mode === prevMode) return;
      prevMode = s.mode;

      if (s.mode === 'flying') {
        const a = sm.debris.geometry.attributes.position.array, i = s.selected;
        const p = new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
        const camPos = p.clone().multiplyScalar(1 + 0.3 / p.length()).add(new THREE.Vector3(0.05, 0.05, 0));
        sm.flyView(camPos, p, 1600, () => {
          st.setState({ fade: true });
          setTimeout(() => {
            sm.startImpact(st.getState().impact.model, (phase) => st.setState({ phase }), (telemetry) => st.setState({ telemetry }));
            st.setState({ mode: 'impact', fade: false });
          }, 400);
        });
      }
      if (s.mode === 'returning') {
        st.setState({ fade: true });
        setTimeout(() => {
          sm.exitImpact();
          st.setState({ fade: false });
          sm.flyView(new THREE.Vector3(2.6, 1.2, 2.6), new THREE.Vector3(0, 0, 0), 1200, () => {
            sm.ctl.minDistance = 1.3; sm.ctl.enabled = true; st.setState({ mode: 'orbit' });
          });
        }, 400);
      }
    });
    const unsubOpt = opt.subscribe(syncVis);
    syncVis();

    return () => { cancelAnimationFrame(raf); unsubSim(); unsubOpt(); eng.dispose(); sm.dispose(); };
  }, []);
  return <canvas ref={ref} aria-label="3D view of orbital debris around Earth" />;
}