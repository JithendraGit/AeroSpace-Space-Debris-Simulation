import { create } from 'zustand';

const KEY = 'debris-atlas-layout-v2';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const saved = load();
const persist = (s) => {
  try { localStorage.setItem(KEY, JSON.stringify({ wins: s.wins, dockW: s.dockW, dockHidden: s.dockHidden, opacity: s.opacity })); } catch { /* storage blocked */ }
};

export const PANELS = [
  ['controls', 'Time controls'], ['inspector', 'Selected object'], ['elements', 'Orbital elements'], ['forces', 'Perturbation lab'],
  ['mass', 'Mass lab'], ['forecast', 'Reentry forecast'], ['integrators', 'Integrator lab'], ['model', 'Force model'],
  ['ground', 'Ground station'], ['sgp4', 'SGP4 comparison'], ['kessler', 'Debris density'], ['telemetry', 'Telemetry'], ['ownership', 'Ownership'],
];
const PRESETS = {
  Presenter: ['controls', 'inspector', 'mass', 'sgp4'],
  Analysis: PANELS.map(([id]) => id),
  Clean: [],
};

let z = 30;
export const useLayout = create((set, get) => ({
  wins: saved.wins || {}, dockW: saved.dockW || 380, dockHidden: !!saved.dockHidden, opacity: saved.opacity ?? 1, zen: false,
  patch: (id, p) => { set((s) => ({ wins: { ...s.wins, [id]: { ...(s.wins[id] || {}), ...p } } })); persist(get()); },
  raise: (id) => set((s) => ({ wins: { ...s.wins, [id]: { ...(s.wins[id] || {}), z: ++z } } })),
  setAllHidden: (hidden) => {
    set((s) => { const wins = { ...s.wins }; PANELS.forEach(([id]) => { wins[id] = { ...(wins[id] || {}), hidden }; }); return { wins }; });
    persist(get());
  },
  preset: (name) => {
    set((s) => {
      const show = new Set(PRESETS[name] || []), wins = { ...s.wins };
      PANELS.forEach(([id]) => { wins[id] = { ...(wins[id] || {}), hidden: !show.has(id) }; });
      return { wins, dockHidden: false };
    });
    persist(get());
  },
  floatAll: (ids) => {
    set((s) => {
      const wins = { ...s.wins }; let k = 0;
      ids.forEach((id) => {
        if (wins[id]?.hidden) return;
        wins[id] = { ...(wins[id] || {}), float: true, x: Math.max(20, window.innerWidth - 400 - k * 26), y: 90 + k * 34, w: 340 }; k++;
      });
      return { wins };
    });
    persist(get());
  },
  setDockW: (dockW) => { set({ dockW }); persist(get()); },
  setDockHidden: (dockHidden) => { set({ dockHidden }); persist(get()); },
  setOpacity: (opacity) => { set({ opacity }); persist(get()); },
  setZen: (zen) => set({ zen }),
  reset: () => { set({ wins: {}, dockW: 380, dockHidden: false, opacity: 1 }); persist(get()); },
}));
