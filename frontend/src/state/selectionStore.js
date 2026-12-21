import { create } from 'zustand';
export const useSelection = create((set) => ({
  showFootprint: true, showTrail: true, showStars: true,
  toggle: (key) => set((s) => ({ [key]: !s[key] })),
}));