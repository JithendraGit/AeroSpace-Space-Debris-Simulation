import { loadRealData } from '../data/realData.js';
import { computeImpact } from '../utils/impactModel.js';

export const analysis = new Map(); // filled by the impact card: NORAD id -> { plan, runs }

// Plain-text facts about the selected object, sent with each question
export async function objectFacts(info) {
  if (!info) return 'No object is selected.';
  const lines = [`Name: ${info.name}, NORAD ${info.norad}`];
  if (info.dead) lines.push('It has burned up in the simulation.');
  else lines.push(`Altitude right now: ${Math.round(info.alt)} km. Speed: ${info.vel.toFixed(2)} km/s.`);
  try {
    const d = (await loadRealData()).debris.find((x) => x.id === info.norad);
    if (d) {
      lines.push(`Perigee ${Math.round(d.perigeeKm)} km, apogee ${Math.round(d.apogeeKm)} km, inclination ${d.i.toFixed(1)} deg, group ${d.group}, type ${d.type}, owner ${d.owner}.`);
      if (d.apogeeKm - d.perigeeKm > 50) lines.push('The orbit is noticeably elliptical, so altitude swings between perigee and apogee every orbit.');
    }
    const m = computeImpact(info);
    lines.push(`Estimated size ${m.size.toFixed(2)} m, mass ${m.mass.toFixed(2)} kg. Illustrative model: ${m.nSurv} pieces survive reentry, ${m.survMass.toFixed(2)} kg.`);
  } catch { /* the basic facts are still useful */ }
  const a = analysis.get(info.norad);
  if (a) {
    lines.push(`Category: ${a.plan.tag}. ${a.plan.why} Actions: ${a.plan.steps.join(' ')}`);
    a.runs?.forEach((r) => lines.push(r.days === null
      ? `Drag x${r.k}: still in orbit after 90 days.`
      : `Drag x${r.k}: reaches 78 km in ${r.days.toFixed(1)} days above ${r.place}.`));
  } else lines.push('Reentry has not been run yet; the user can press "Where could it come down?".');
  return lines.join('\n');
}
