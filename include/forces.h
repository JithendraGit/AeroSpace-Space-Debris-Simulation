/**
 * @file forces.h
 * @brief Perturbing force/acceleration models for the debris reentry simulator.
 *
 * This module computes the total instantaneous acceleration acting on a
 * piece of orbital debris under the "perturbed two-body" force model:
 * point-mass Earth gravity, J2 oblateness perturbation, and exponential-
 * atmosphere aerodynamic drag. compute_total_acceleration() is the single
 * entry point the RK4 integrator calls at every substep.
 *
 * All quantities are SI base units (meters, seconds, kg, radians) unless
 * otherwise noted. All functions are pure (no side effects) and take/return
 * structs by value, per project convention.
 */
#ifndef FORCES_H
#define FORCES_H

#include "types.h"

/**
 * @brief Computes point-mass two-body gravitational acceleration.
 *
 * Implements the Newtonian two-body gravity law:
 *     a = -MU * r / |r|^3
 * where MU is Earth's standard gravitational parameter (m^3/s^2) and r is
 * the position vector (m) from Earth's center to the debris object. The
 * negative sign ensures the acceleration always points toward the origin
 * (Earth's center), i.e. gravitational attraction.
 *
 * @param r Position vector of the debris object in the ECI frame [m].
 * @return  Gravitational acceleration vector [m/s^2].
 */
Vector3D compute_gravity_accel(Vector3D r);

/**
 * @brief Computes the J2 (Earth oblateness) perturbing acceleration.
 *
 * Earth's equatorial bulge causes a deviation from a perfect spherical
 * gravity field, captured to second order by the J2 zonal harmonic. The
 * standard closed-form ECI acceleration (Vallado, "Fundamentals of
 * Astrodynamics and Applications") is:
 *
 *   a_x = (3/2) * J2 * MU * R_EARTH^2 / r^5 * x * (5*(z/r)^2 - 1)
 *   a_y = (3/2) * J2 * MU * R_EARTH^2 / r^5 * y * (5*(z/r)^2 - 1)
 *   a_z = (3/2) * J2 * MU * R_EARTH^2 / r^5 * z * (5*(z/r)^2 - 3)
 *
 * where r = |r| is the geocentric distance (m), and x, y, z are the ECI
 * position components (m). Physically, this term captures the extra
 * "pull" toward the equatorial plane and the reduced pull near the poles
 * caused by Earth's non-spherical mass distribution. J2 and R_EARTH are
 * pulled from constants.h.
 *
 * @param r Position vector of the debris object in the ECI frame [m].
 * @return  J2 perturbing acceleration vector [m/s^2].
 */
Vector3D compute_j2_accel(Vector3D r);

/**
 * @brief Computes atmospheric density at a given altitude via an
 *        exponential atmosphere model.
 *
 * Implements:
 *     rho(h) = RHO0 * exp(-h / H_SCALE)
 * where h is altitude above Earth's surface (m), RHO0 is the reference
 * sea-level density (kg/m^3), and H_SCALE is the atmospheric scale height
 * (m), both defined in constants.h.
 *
 * ENGINEERING SIMPLIFICATION: This model assumes a static, non-rotating
 * atmosphere. It does NOT include the co-rotation term that would add the
 * relative velocity contribution from Earth's rotation to the drag
 * calculation, since no Earth angular velocity constant (e.g. OMEGA_EARTH)
 * is currently defined in constants.h. This is an accepted simplification
 * consistent with the project's "perturbed two-body" framing (as opposed
 * to a full rotating-atmosphere/rotating-frame treatment). If higher
 * fidelity is later required, this would be the first extension point.
 *
 * @param altitude_m Altitude above Earth's mean surface [m]. May be
 *                    negative if the object is below R_EARTH; the
 *                    exponential model still evaluates (yielding a larger
 *                    density), which is physically meaningless below the
 *                    surface but numerically harmless for integration.
 * @return Atmospheric density at the given altitude [kg/m^3].
 */
double compute_atmospheric_density(double altitude_m);

/**
 * @brief Computes aerodynamic drag acceleration on the debris object.
 *
 * Implements the standard drag equation:
 *     a_drag = -0.5 * rho * C_d * (A / m) * |v| * v
 * where rho is local atmospheric density (kg/m^3) at the object's current
 * altitude, C_d is the dimensionless drag coefficient, A is cross-sectional
 * area (m^2), m is object mass (kg), and v is the ECI velocity vector
 * (m/s). The result is directed exactly opposite to the velocity vector
 * (drag always opposes motion), scaled by the drag magnitude.
 *
 * Altitude is derived as |r| - R_EARTH and passed to
 * compute_atmospheric_density() to obtain rho.
 *
 * @param state Current state vector (position [m] and velocity [m/s]) of
 *              the debris object in the ECI frame.
 * @param props Physical properties of the debris object (mass, area,
 *              drag coefficient, NORAD ID).
 * @return Drag acceleration vector [m/s^2].
 */
Vector3D compute_drag_accel(StateVector state, DebrisProperties props);

/**
 * @brief Computes the total perturbing acceleration on the debris object.
 *
 * Sums point-mass gravity, J2 oblateness, and atmospheric drag into a
 * single net acceleration vector:
 *     a_total = a_gravity + a_j2 + a_drag
 *
 * This is the single function the RK4 integrator calls at every substep
 * to evaluate the equations of motion (dv/dt = a_total, dr/dt = v).
 *
 * @param state Current state vector (position [m] and velocity [m/s]) of
 *              the debris object in the ECI frame.
 * @param props Physical properties of the debris object (mass, area,
 *              drag coefficient, NORAD ID).
 * @return Total acceleration vector [m/s^2].
 */
Vector3D compute_total_acceleration(StateVector state, DebrisProperties props);

#endif /* FORCES_H */