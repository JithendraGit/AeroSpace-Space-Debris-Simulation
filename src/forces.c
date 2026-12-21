/**
 * @file forces.c
 * @brief Implementation of the perturbing force/acceleration models.
 *
 * See forces.h for full physical documentation of each function. This
 * file implements point-mass gravity, J2 oblateness, exponential-
 * atmosphere drag, and their summation into a total acceleration for
 * use by the RK4 integrator.
 */
#include "forces.h"
#include "vector3d.h"
#include "constants.h"
#include <math.h>

Vector3D compute_gravity_accel(Vector3D r) {
    double r_mag = vector3d_magnitude(r);
    double r_mag3 = r_mag * r_mag * r_mag;

    return vector3d_scale(r, -MU / r_mag3);
}

Vector3D compute_j2_accel(Vector3D r) {
    double r_mag = vector3d_magnitude(r);
    double r2 = r_mag * r_mag;
    double r5 = r2 * r2 * r_mag;
    double z2_over_r2 = (r.z * r.z) / r2;
    double common_factor = 1.5 * J2 * MU * R_EARTH * R_EARTH / r5;

    Vector3D a_j2;
    a_j2.x = common_factor * r.x * (5.0 * z2_over_r2 - 1.0);
    a_j2.y = common_factor * r.y * (5.0 * z2_over_r2 - 1.0);
    a_j2.z = common_factor * r.z * (5.0 * z2_over_r2 - 3.0);

    return a_j2;
}

double compute_atmospheric_density(double altitude_m) {
    return RHO0 * exp(-altitude_m / H_SCALE);
}

Vector3D compute_drag_accel(StateVector state, DebrisProperties props) {
    double r_mag = vector3d_magnitude(state.r);
    double altitude_m = r_mag - R_EARTH;
    double rho = compute_atmospheric_density(altitude_m);
    double v_mag = vector3d_magnitude(state.v);

    /* Scalar drag magnitude coefficient; negative sign folds the
     * "opposes velocity" requirement directly into the scale factor. */
    double drag_coeff = -0.5 * rho * props.C_d * (props.A / props.m) * v_mag;

    return vector3d_scale(state.v, drag_coeff);
}

Vector3D compute_total_acceleration(StateVector state, DebrisProperties props) {
    Vector3D a_gravity = compute_gravity_accel(state.r);
    Vector3D a_j2 = compute_j2_accel(state.r);
    Vector3D a_drag = compute_drag_accel(state, props);

    Vector3D a_total = vector3d_add(a_gravity, a_j2);
    a_total = vector3d_add(a_total, a_drag);

    return a_total;
}