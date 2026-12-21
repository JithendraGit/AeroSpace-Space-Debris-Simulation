// frontend/src/data/sgp4Truth.js
import { json2satrec, propagate } from 'satellite.js';

export function makeSatrec(o) {
  return json2satrec({
    OBJECT_NAME: o.name, OBJECT_ID: o.intl ?? '', EPOCH: o.epoch,
    MEAN_MOTION: o.n, ECCENTRICITY: o.e, INCLINATION: o.i,
    RA_OF_ASC_NODE: o.raan, ARG_OF_PERICENTER: o.argp, MEAN_ANOMALY: o.M,
    EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U', NORAD_CAT_ID: o.id,
    ELEMENT_SET_NO: 999, REV_AT_EPOCH: 0,
    BSTAR: o.bstar ?? 0, MEAN_MOTION_DOT: o.ndot ?? 0, MEAN_MOTION_DDOT: o.nddot ?? 0,
  });
}

// Returns { r:[x,y,z] km, v:[vx,vy,vz] km/s } in TEME, or null if SGP4 failed.
export function sgp4State(satrec, date) {
  const s = propagate(satrec, date);
  if (!s || !s.position || typeof s.position.x !== 'number') return null;
  return { r: [s.position.x, s.position.y, s.position.z], v: [s.velocity.x, s.velocity.y, s.velocity.z] };
}