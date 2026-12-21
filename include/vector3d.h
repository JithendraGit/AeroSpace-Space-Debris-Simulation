#ifndef VECTOR3D_H
#define VECTOR3D_H

#include "types.h"

/**
 * @brief Adds two 3D vectors component-wise.
 *
 * Computes result = a + b. Used throughout the force model to accumulate
 * acceleration contributions (point-mass gravity + J2 + atmospheric drag)
 * and in the RK4 integrator to combine stage derivatives.
 *
 * @param a First vector operand [SI units, context-dependent: m, m/s, m/s^2].
 * @param b Second vector operand [same units as a].
 * @return Vector3D The component-wise sum a + b.
 */
Vector3D vector3d_add(Vector3D a, Vector3D b);

/**
 * @brief Subtracts one 3D vector from another component-wise.
 *
 * Computes result = a - b. Used to form relative position/velocity vectors.
 *
 * @param a Minuend vector [SI units].
 * @param b Subtrahend vector [same units as a].
 * @return Vector3D The component-wise difference a - b.
 */
Vector3D vector3d_subtract(Vector3D a, Vector3D b);

/**
 * @brief Scales a 3D vector by a scalar multiplier.
 *
 * Computes result = v * scalar. Used to scale a unit vector by an
 * acceleration magnitude, or to scale an RK4 stage derivative by dt or a
 * dt fraction (e.g. DT / 2.0).
 *
 * @param v Vector to scale [SI units].
 * @param scalar Dimensionless (or unit-bearing) multiplier.
 * @return Vector3D The scaled vector v * scalar.
 */
Vector3D vector3d_scale(Vector3D v, double scalar);

/**
 * @brief Computes the dot (scalar) product of two 3D vectors.
 *
 * Computes a . b = a.x*b.x + a.y*b.y + a.z*b.z. Used to project velocity
 * onto a radial unit vector, and internally by vector3d_magnitude() via
 * vector3d_dot(v, v).
 *
 * @param a First vector operand [SI units].
 * @param b Second vector operand [SI units].
 * @return double The scalar dot product [units of a's units * b's units].
 */
double vector3d_dot(Vector3D a, Vector3D b);

/**
 * @brief Computes the cross product of two 3D vectors.
 *
 * Computes result = a x b (right-hand rule):
 *   result.x = a.y*b.z - a.z*b.y
 *   result.y = a.z*b.x - a.x*b.z
 *   result.z = a.x*b.y - a.y*b.x
 * Used to compute specific angular momentum (r x v) and orbital plane
 * normals during Keplerian-to-Cartesian state conversion.
 *
 * @param a First vector operand [SI units].
 * @param b Second vector operand [SI units].
 * @return Vector3D The vector cross product a x b.
 */
Vector3D vector3d_cross(Vector3D a, Vector3D b);

/**
 * @brief Computes the Euclidean magnitude (length) of a 3D vector.
 *
 * Computes ||v|| = sqrt(v.x^2 + v.y^2 + v.z^2). Used to derive orbital
 * radius from a position vector, speed from a velocity vector, and
 * altitude (radius - R_EARTH) for telemetry and Karman-line checks.
 *
 * @param v Vector whose magnitude is computed [SI units].
 * @return double The non-negative scalar magnitude of v [same units as v].
 */
double vector3d_magnitude(Vector3D v);

/**
 * @brief Computes the unit vector (direction) of a 3D vector.
 *
 * Computes v / ||v||. Used to obtain the radial unit vector for
 * gravity/J2 acceleration and the velocity-aligned unit vector for
 * atmospheric drag.
 *
 * DEGENERATE CASE: If v has zero (or numerically negligible) magnitude,
 * this function returns the zero vector (0,0,0) instead of dividing by
 * zero. A zero-length input has no defined direction, so silently
 * returning zero avoids propagating NaN/Inf into the integrator. This
 * should only ever be triggered by an upstream bug (e.g. r = 0 at Earth's
 * center), since no physically valid state in this simulation should
 * produce a zero-magnitude vector.
 *
 * @param v Vector to normalize [SI units].
 * @return Vector3D The unit vector in the direction of v, or (0,0,0) if
 *         v is zero-magnitude (within floating-point tolerance).
 */
Vector3D vector3d_normalize(Vector3D v);

/**
 * @brief Returns the zero vector (0, 0, 0).
 *
 * Convenience constructor used to initialize accumulators before summing
 * force/acceleration contributions, and to initialize RK4 stage vectors.
 *
 * @return Vector3D The zero vector (0.0, 0.0, 0.0).
 */
Vector3D vector3d_zero(void);

#endif /* VECTOR3D_H */