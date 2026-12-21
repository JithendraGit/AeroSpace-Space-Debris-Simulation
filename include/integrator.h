#ifndef INTEGRATOR_H
#define INTEGRATOR_H

#include "types.h"

/**
 * @brief Advances a StateVector forward in time by one fixed step using
 *        classical 4th-order Runge-Kutta (RK4) integration.
 *
 * Integrates the coupled first-order ODE system:
 *   dr/dt = v
 *   dv/dt = a(r, v)
 * where a(r, v) is supplied by compute_total_acceleration() (forces.h),
 * which sums point-mass gravity, J2 oblateness, and atmospheric drag.
 *
 * The classical RK4 update rule is:
 *   k1 = f(t,       y)
 *   k2 = f(t + h/2, y + h/2 * k1)
 *   k3 = f(t + h/2, y + h/2 * k2)
 *   k4 = f(t + h,   y + h   * k3)
 *   y_new = y + (h/6) * (k1 + 2*k2 + 2*k3 + k4)
 * applied independently (but synchronously, per stage) to the position
 * and velocity components of the state vector, since the force model is
 * time-invariant (autonomous) and depends only on r and v.
 *
 * @param state The current StateVector (position [m], velocity [m/s]) at
 *              the start of the step.
 * @param props DebrisProperties of the object being propagated (mass,
 *              cross-sectional area, drag coefficient) required by the
 *              drag term inside compute_total_acceleration().
 * @param dt    Integration step size in seconds. The project standard
 *              value is DT (see constants.h), but this is accepted as an
 *              explicit parameter so the calling simulation loop retains
 *              control of step size (e.g., for adaptive re-stepping near
 *              the Karman line in a later module).
 * @return      The propagated StateVector one step (dt seconds) later.
 */
StateVector rk4_step(StateVector state, DebrisProperties props, double dt);

/**
 * @brief Converts a raw StateVector plus simulation time and acceleration
 *        into a human/log-friendly Telemetry record.
 *
 * Performs the following unit conversions:
 *   - altitude_km = (|r| - R_EARTH) / 1000.0
 *       |r| is the geocentric distance in meters (SI base unit); R_EARTH
 *       (meters, from constants.h) is subtracted to get height above the
 *       mean spherical Earth surface, then divided by 1000 to convert
 *       meters to kilometers.
 *   - speed_kms = |v| / 1000.0
 *       |v| is speed in meters/second (SI base unit); dividing by 1000
 *       converts to kilometers/second, the conventional orbital-speed unit.
 *   - accel_ms2 = |accel|
 *       Acceleration magnitude is already in SI base units (m/s^2), so no
 *       conversion is applied; it is passed through directly.
 *
 * @param state The StateVector (position [m], velocity [m/s]) to log.
 * @param t     Simulation elapsed time in seconds since propagation start.
 * @param accel The acceleration vector [m/s^2] active at this state,
 *              typically the k1 (initial-stage) acceleration from the
 *              rk4_step() call that produced this state, so the logged
 *              acceleration is physically consistent with the logged
 *              position/velocity.
 * @return      A fully populated Telemetry record.
 */
Telemetry state_to_telemetry(StateVector state, double t, Vector3D accel);

#endif /* INTEGRATOR_H */