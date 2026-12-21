#include "integrator.h"
#include "vector3d.h"
#include "forces.h"
#include "constants.h"

StateVector rk4_step(StateVector state, DebrisProperties props, double dt) {
    Vector3D k1_r, k1_v;
    Vector3D k2_r, k2_v;
    Vector3D k3_r, k3_v;
    Vector3D k4_r, k4_v;
    StateVector stage_state;
    Vector3D r_slope_sum, v_slope_sum;
    StateVector new_state;

    /*
     * Stage 1: derivatives evaluated at the initial state (t).
     * dr/dt = v, dv/dt = a(r, v)
     */
    k1_r = state.v;
    k1_v = compute_total_acceleration(state, props);

    /*
     * Stage 2: derivatives evaluated at the midpoint (t + dt/2), using
     * stage-1 slopes to step the position and velocity there.
     */
    stage_state.r = vector3d_add(state.r, vector3d_scale(k1_r, dt / 2.0));
    stage_state.v = vector3d_add(state.v, vector3d_scale(k1_v, dt / 2.0));
    k2_r = stage_state.v;
    k2_v = compute_total_acceleration(stage_state, props);

    /*
     * Stage 3: derivatives evaluated at the midpoint (t + dt/2) again,
     * this time using the (typically more accurate) stage-2 slopes.
     */
    stage_state.r = vector3d_add(state.r, vector3d_scale(k2_r, dt / 2.0));
    stage_state.v = vector3d_add(state.v, vector3d_scale(k2_v, dt / 2.0));
    k3_r = stage_state.v;
    k3_v = compute_total_acceleration(stage_state, props);

    /*
     * Stage 4: derivatives evaluated at the full step endpoint (t + dt),
     * using stage-3 slopes.
     */
    stage_state.r = vector3d_add(state.r, vector3d_scale(k3_r, dt));
    stage_state.v = vector3d_add(state.v, vector3d_scale(k3_v, dt));
    k4_r = stage_state.v;
    k4_v = compute_total_acceleration(stage_state, props);

    /*
     * Weighted combination: y_new = y + (dt/6) * (k1 + 2*k2 + 2*k3 + k4)
     * applied separately to the position slopes (r_*) and velocity
     * slopes (v_*).
     */
    r_slope_sum = vector3d_add(
        vector3d_add(k1_r, vector3d_scale(k2_r, 2.0)),
        vector3d_add(vector3d_scale(k3_r, 2.0), k4_r));

    v_slope_sum = vector3d_add(
        vector3d_add(k1_v, vector3d_scale(k2_v, 2.0)),
        vector3d_add(vector3d_scale(k3_v, 2.0), k4_v));

    new_state.r = vector3d_add(state.r, vector3d_scale(r_slope_sum, dt / 6.0));
    new_state.v = vector3d_add(state.v, vector3d_scale(v_slope_sum, dt / 6.0));

    return new_state;
}

Telemetry state_to_telemetry(StateVector state, double t, Vector3D accel) {
    Telemetry telem;
    double r_mag_m;
    double v_mag_ms;
    double a_mag_ms2;

    r_mag_m = vector3d_magnitude(state.r);
    v_mag_ms = vector3d_magnitude(state.v);
    a_mag_ms2 = vector3d_magnitude(accel);

    telem.t = t;
    telem.r = state.r;
    telem.v = state.v;

    /* meters -> kilometers, and geocentric distance -> altitude above
     * the mean spherical Earth surface (R_EARTH, meters) */
    telem.altitude_km = (r_mag_m - R_EARTH) / 1000.0;

    /* meters/second -> kilometers/second */
    telem.speed_kms = v_mag_ms / 1000.0;

    /* already SI (m/s^2); no conversion needed */
    telem.accel_ms2 = a_mag_ms2;

    return telem;
}