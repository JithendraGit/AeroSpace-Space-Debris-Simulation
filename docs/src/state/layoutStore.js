import { create } from 'zustand';

const KEY = 'debris-atlas-layout-v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = (wins) => { try { localStorage.setItem(KEY, JSON.stringify(wins)); } catch { /* storage blocked */ } };

export const PANELS = [
  ['controls', 'Time controls'], ['inspector', 'Selected object'], ['elements', 'Orbital elements'], ['forces', 'Perturbation lab'],
  ['mass', 'Mass lab'], ['forecast', 'Reentry forecast'], ['integrators', 'Integrator lab'], ['model', 'Force model'],
  ['ground', 'Ground station'], ['sgp4', 'SGP4 comparison'], ['kessler', 'Debris density'], ['telemetry', 'Telemetry'], ['ownership', 'Ownership'],
];

let z = 30;
export const useLayout = create((set) => ({
  wins: load(),
  patch: (id, p) => set((s) => { const wins = { ...s.wins, [id]: { ...(s.wins[id] || {}), ...p } }; save(wins); return { wins }; }),
  raise: (id) => set((s) => ({ wins: { ...s.wins, [id]: { ...(s.wins[id] || {}), z: ++z } } })),
  setAllHidden: (hidden) => set((s) => {
    const wins = { ...s.wins };
    PANELS.forEach(([id]) => { wins[id] = { ...(wins[id] || {}), hidden }; });
    save(wins); return { wins };
  }),
  reset: () => { save({}); set({ wins: {} }); },
}));
