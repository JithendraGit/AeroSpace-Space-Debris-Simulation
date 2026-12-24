import { useSim } from '../state/simulationStore.js';
export class EngineBridge {
  constructor(onFrame, onTrack, onResult) {
    this.onResult = onResult; this.mc = null;
    this.w = new Worker(new URL('./engine.worker.js', import.meta.url), { type: 'module' });
    this.w.onmessage = ({ data }) => {
      if (data.type === 'frame') onFrame(data);
      else if (data.type === 'track') onTrack(data);
      else if (data.type === 'compare') onResult({ kind: 'compare', data });
      else if (data.type === 'mcstate') this.runForecast(data);
      else if (data.type === 'ready') useSim.setState({ catalogIds: Array.from(data.ids || []) });
    };
    this.w.postMessage({ type: 'init' });
  }
  tick(dt, selected) { this.w.postMessage({ type: 'tick', dt, selected }); }
  track(id) { this.w.postMessage({ type: 'track', id }); }
  compare(id) { this.w.postMessage({ type: 'compare', id }); }
  config(flags, solar) { this.w.postMessage({ type: 'config', flags, solar }); }
  forecast(id) { this.w.postMessage({ type: 'mcinit', id }); }
  runForecast(state) {
    if (this.mc) this.mc.terminate();
    this.mc = new Worker(new URL('./mc.worker.js', import.meta.url), { type: 'module' });
    this.mc.onmessage = ({ data }) => this.onResult({ kind: data.type, data });
    this.mc.postMessage(state);
  }
  dispose() { this.w.terminate(); if (this.mc) this.mc.terminate(); }
}
