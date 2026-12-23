import { create } from 'zustand';
import { computeImpact } from '../utils/impactModel.js';

export const useSim = create((set) => ({
  paused: false, warp: 60, simTime: 0, reentered: 0, events: [], selected: null, info: null, j2: false,
  flags: { zonal: true, drag: true, sun: true, moon: true, srp: true }, solar: 1,
  compare: null, forecast: null, forecastKey: 0,
  view: 'earth', solarScale: 'compressed', tour: false, resetKey: 0, solarFocus: null,
  trackId: null, catalogIds: null,
  impactChapter: null, impactPaused: false, impactSpeed: 1, impactAuto: false, impactNoPause: false, impactResumeKey: 0,
  mode: 'orbit', fade: false, impact: null, phase: 0, telemetry: { alt: 120, speed: 7.8 }, replayKey: 0,
  setView: (view) => set({ view }),
  setSolarScale: (solarScale) => set({ solarScale }),
  setTour: (tour) => set({ tour }),
  setSolarFocus: (solarFocus) => set({ solarFocus }),
  setTrack: (trackId) => set({ trackId }),
  setImpactSpeed: (impactSpeed) => set({ impactSpeed }),
  setImpactAuto: (impactAuto) => set({ impactAuto }),
  setImpactNoPause: (impactNoPause) => set({ impactNoPause }),
  impactResume: () => set((s) => ({ impactPaused: false, impactChapter: null, impactResumeKey: s.impactResumeKey + 1 })),
  resetView: () => set((s) => ({ resetKey: s.resetKey + 1 })),
  setPaused: (paused) => set({ paused }),
  setWarp: (warp) => set({ warp }),
  setSelected: (selected) => set((s) => ({
    selected, info: null, compare: null, forecast: null, warp: selected === null ? s.warp : Math.min(s.warp, 60),
  })),
  setFlag: (k) => set((s) => ({ flags: { ...s.flags, [k]: !s.flags[k] } })),
  setSolar: (solar) => set({ solar }),
  requestForecast: () => set((s) => ({ forecastKey: s.forecastKey + 1, forecast: { running: true, done: 0, total: 30 } })),
  startImpact: (info) => set({ mode: 'flying', impact: { info, model: computeImpact(info) }, phase: 0 }),
  backToOrbit: () => set({ mode: 'returning' }),
  replay: () => set((s) => ({ replayKey: s.replayKey + 1, phase: 0 })),
}));
