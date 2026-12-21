export const RE = 6378.137;            // Earth equatorial radius, km
export const MU = 398600.4418;         // Earth gravitational parameter, km^3/s^2
export const MU_SUN = 1.32712440018e11;
export const MU_MOON = 4902.800066;
export const J = [0, 0, 1.08263e-3, -2.532e-6, -1.619e-6]; // zonal harmonics J0..J4 (index = degree)
export const WE = 7.2921159e-5;        // Earth rotation rate, rad/s
export const F_EARTH = 1 / 298.257223563; // Earth flattening
export const AU = 149597870.7;         // km
export const P_SR = 4.56e-6;           // solar radiation pressure at 1 AU, N/m^2
export const CD = 2.2;                 // drag coefficient
export const CR = 1.3;                 // reflectivity coefficient
export const DEG = Math.PI / 180;