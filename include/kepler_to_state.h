#ifndef ORBITAL_ELEMENTS_H
#define ORBITAL_ELEMENTS_H

#include "types.h"

/**
 * Solves Kepler's Equation, M = E - e*sin(E), for the eccentric anomaly E,
 * using Newton-Raphson iteration.
 *
 * Physical meaning:
 *   The mean anomaly M is a fictitious angle that advances linearly with
 *   time and is directly available from a TLE's epoch mean anomaly. The
 *   eccentric anomaly E is the corresponding angle measured on the
 *   auxiliary circle that circumscribes the elliptical orbit. Kepler's
 *   Equation relates the two, but has no closed-form algebraic inverse,
 *   so E must be found numerically.
 *
 * Convergence:
 *   Iterates until the Newton-Raphson step size falls below
 *   KEPLER_TOL_RAD (defined in orbital_elements.c), or until
 *   KEPLER_MAX_ITER iterations have been performed, whichever comes
 *   first. The iteration cap guarantees the function always terminates,
 *   even for pathological or malformed inputs.
 *
 * @param mean_anomaly_rad  Mean anomaly M, in radians. Internally wrapped
 *                          into [-pi, pi] for well-behaved convergence.
 * @param eccentricity      Orbital eccentricity e, dimensionless,
 *                          expected range 0 <= e < 1 (closed ellipse).
 * @return                  Eccentric anomaly E, in radians.
 */
double solve_kepler_equation(double mean_anomaly_rad, double eccentricity);

/**
 * Converts a set of classical Keplerian orbital elements into a Cartesian
 * state vector (position and velocity) expressed in the Earth-Centered
 * Inertial (ECI) frame, evaluated at the elements' epoch mean anomaly.
 *
 * Physical meaning:
 *   Keplerian elements describe an orbit's size, shape, and orientation,
 *   but not an instantaneous position/velocity. This function reconstructs
 *   the state vector by:
 *     1. Solving Kepler's Equation for eccentric anomaly E.
 *     2. Deriving the true anomaly nu from E via the half-angle identity.
 *     3. Computing position/velocity in the perifocal (PQW) frame, where
 *        the orbit is a simple planar ellipse with the P-axis pointing
 *        toward periapsis.
 *     4. Rotating PQW -> ECI via the classical 3-1-3 Euler sequence:
 *        R3(-RAAN) * R1(-inclination) * R3(-argument of perigee).
 *
 * @param elements  Keplerian orbital elements. Angles (inclination_rad,
 *                  raan_rad, argp_rad, mean_anomaly_rad) in radians,
 *                  mean_motion_rad_s in radians/second, eccentricity
 *                  dimensionless, epoch_jd as a Julian date (unused by
 *                  this conversion itself; the state is evaluated at the
 *                  epoch mean anomaly already carried in the elements).
 * @return          StateVector with position r in meters and velocity v
 *                  in meters/second, both in the ECI frame.
 */
StateVector keplerian_to_state_vector(KeplerianElements elements);

#endif /* ORBITAL_ELEMENTS_H */