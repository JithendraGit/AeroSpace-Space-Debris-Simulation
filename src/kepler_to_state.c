#include <math.h>
#include "types.h"
#include "constants.h"
#include "vector3d.h"
#include "kepler_to_state.h"

/* MinGW's math.h only exposes M_PI when __STRICT_ANSI__ is not defined,
   which is the normal case for our build command (no -std=c* flag forces
   strict ANSI mode). This guard keeps the file portable regardless. */
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

/* Convergence tolerance for Newton-Raphson iteration on Kepler's
   Equation, in radians. 1e-10 rad corresponds to sub-millimeter position
   error even at geostationary radii, far tighter than RK4/dt=0.001s
   integration error, so it will never be the dominant error source. */
#define KEPLER_TOL_RAD 1.0e-10

/* Maximum Newton-Raphson iterations before returning the best available
   estimate. Well-conditioned orbits (e < 0.8) converge in under 5
   iterations; this cap only guards against malformed/degenerate input
   and guarantees the function always terminates. */
#define KEPLER_MAX_ITER 100

double solve_kepler_equation(double mean_anomaly_rad, double eccentricity)
{
    double M = mean_anomaly_rad;
    double e = eccentricity;
    double E;
    double f, f_prime, delta;
    int iter;

    /* Wrap M into [-pi, pi]. Newton-Raphson on Kepler's Equation converges
       reliably in this range; large or negative-multiple-of-2*pi inputs
       (e.g. accumulated from long propagation) would otherwise slow or
       destabilize convergence. */
    M = fmod(M, 2.0 * M_PI);
    if (M > M_PI) {
        M -= 2.0 * M_PI;
    } else if (M < -M_PI) {
        M += 2.0 * M_PI;
    }

    /* Initial guess. E ~= M is a good starting point for low-to-moderate
       eccentricity; for highly eccentric orbits, starting near pi (apoapsis
       region) converges faster since the M-E relationship is most
       nonlinear near periapsis. */
    E = (e < 0.8) ? M : M_PI;

    for (iter = 0; iter < KEPLER_MAX_ITER; iter++) {
        /* f(E) = E - e*sin(E) - M is Kepler's Equation rearranged to a
           root-find; f(E) = 0 at the true eccentric anomaly. */
        f = E - e * sin(E) - M;

        /* f'(E) = 1 - e*cos(E) is the local slope used by Newton-Raphson
           to compute the next step. */
        f_prime = 1.0 - e * cos(E);

        delta = f / f_prime;
        E -= delta;

        if (fabs(delta) < KEPLER_TOL_RAD) {
            break;
        }
    }

    return E;
}

StateVector keplerian_to_state_vector(KeplerianElements elements)
{
    double e = elements.eccentricity;
    double inc = elements.inclination_rad;
    double raan = elements.raan_rad;
    double argp = elements.argp_rad;
    double n = elements.mean_motion_rad_s;

    double E, nu, cos_nu, sin_nu;
    double a, p, r_mag, v_scale;
    double cos_O, sin_O, cos_i, sin_i, cos_w, sin_w;
    double R11, R12, R21, R22, R31, R32;
    Vector3D r_pqw, v_pqw, r_eci, v_eci;
    StateVector state;

    /* Step 1: Eccentric anomaly E (rad) from Kepler's Equation. */
    E = solve_kepler_equation(elements.mean_anomaly_rad, e);

    /* Step 2: True anomaly nu (rad) -- the actual geometric angle swept
       from periapsis -- via the numerically robust half-angle identity
       (valid and well-conditioned for all e in [0, 1)). */
    nu = 2.0 * atan2(sqrt(1.0 + e) * sin(E / 2.0),
                      sqrt(1.0 - e) * cos(E / 2.0));
    cos_nu = cos(nu);
    sin_nu = sin(nu);

    /* Step 3: Semi-major axis a (m) from Kepler's Third Law,
       n^2 * a^3 = MU, using the TLE-derived mean motion n (rad/s). */
    a = cbrt(MU / (n * n));

    /* Semi-latus rectum p (m): the perifocal-frame shape parameter,
       independent of true anomaly, from a and eccentricity. */
    p = a * (1.0 - e * e);

    /* Orbital radius r_mag (m) at this true anomaly, from the polar
       form of the conic orbit equation. */
    r_mag = p / (1.0 + e * cos_nu);

    /* Characteristic speed scale sqrt(MU/p) (m/s), used to build both
       perifocal velocity components below. */
    v_scale = sqrt(MU / p);

    /* Step 4: Position/velocity in the perifocal (PQW) frame. The P-axis
       points toward periapsis, the Q-axis is 90 degrees ahead in the
       direction of motion, and the orbit lies entirely in the P-Q plane
       (W-axis, i.e. z, is always zero here). */
    r_pqw.x = r_mag * cos_nu;
    r_pqw.y = r_mag * sin_nu;
    r_pqw.z = 0.0;

    /* Perifocal velocity from the vis-viva relation expressed in
       polar/perifocal coordinates. */
    v_pqw.x = -v_scale * sin_nu;
    v_pqw.y = v_scale * (e + cos_nu);
    v_pqw.z = 0.0;

    /* Step 5: Rotate PQW -> ECI via the classical 3-1-3 Euler sequence
       R3(-RAAN) * R1(-inclination) * R3(-argp). Because r_pqw.z and
       v_pqw.z are always 0, only the six matrix entries that multiply
       the x/y (P/Q) components are needed -- the z-row/column of the
       full rotation matrix would only ever multiply zero here. */
    cos_O = cos(raan);
    sin_O = sin(raan);
    cos_i = cos(inc);
    sin_i = sin(inc);
    cos_w = cos(argp);
    sin_w = sin(argp);

    R11 = cos_O * cos_w - sin_O * sin_w * cos_i;
    R12 = -cos_O * sin_w - sin_O * cos_w * cos_i;

    R21 = sin_O * cos_w + cos_O * sin_w * cos_i;
    R22 = -sin_O * sin_w + cos_O * cos_w * cos_i;

    R31 = sin_w * sin_i;
    R32 = cos_w * sin_i;

    r_eci.x = R11 * r_pqw.x + R12 * r_pqw.y;
    r_eci.y = R21 * r_pqw.x + R22 * r_pqw.y;
    r_eci.z = R31 * r_pqw.x + R32 * r_pqw.y;

    v_eci.x = R11 * v_pqw.x + R12 * v_pqw.y;
    v_eci.y = R21 * v_pqw.x + R22 * v_pqw.y;
    v_eci.z = R31 * v_pqw.x + R32 * v_pqw.y;

    state.r = r_eci;
    state.v = v_eci;

    return state;
}