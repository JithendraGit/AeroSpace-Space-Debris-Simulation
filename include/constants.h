#ifndef CONSTANTS_H
#define CONSTANTS_H

/**
 * @file constants.h
 * @brief Physical, simulation, and network constants for the space debris
 *        reentry simulation engine.
 *
 * All values are defined via #define to avoid runtime storage and to
 * eliminate any One-Definition-Rule risk across translation units. Every
 * other file in this project must #include "constants.h" and reference
 * these named constants only -- no magic numbers are permitted elsewhere.
 *
 * Unless otherwise noted in a constant's own comment, values are given in
 * SI base units (meters, seconds, kg, radians).
 */

/**
 * @brief Earth's standard gravitational parameter (mu = G * M_earth), used
 *        in the point-mass two-body acceleration term:
 *        a_gravity = -MU / r^2 * r_hat.
 *
 * Units: m^3/s^2
 */
#define MU 3.986004418e14

/**
 * @brief Earth's equatorial radius (WGS84 reference ellipsoid), used as the
 *        reference surface for altitude computations.
 *
 * Units: meters
 */
#define R_EARTH 6378137.0

/**
 * @brief Earth's second dynamic form factor (oblateness coefficient),
 *        governing the magnitude of the J2 gravitational perturbation
 *        (the dominant non-spherical term in Earth's gravity field).
 *
 * Units: dimensionless
 */
#define J2 1.08263e-3

/**
 * @brief Sea-level reference atmospheric density, used as the baseline
 *        in the exponential atmosphere model:
 *        rho(h) = RHO0 * exp(-h / H_SCALE).
 *
 * Units: kg/m^3
 */
#define RHO0 1.225

/**
 * @brief Atmospheric scale height for the exponential density model. This
 *        is a simplified single-layer approximation of the real,
 *        altitude-varying scale height and is treated as constant across
 *        all altitudes in this engine.
 *
 * Units: meters
 */
#define H_SCALE 8500.0

/**
 * @brief Altitude above the WGS84 ellipsoid (the Karman line) at which
 *        propagation terminates and the object is considered to have
 *        reentered / reached the atmospheric interface.
 *
 * Units: meters
 */
#define KARMAN_LINE_M 80000.0

/**
 * @brief Fixed integration timestep for the RK4 numerical propagator.
 *        Chosen to resolve high-drag, high-curvature dynamics during
 *        late-stage reentry without adaptive step control.
 *
 * Units: seconds
 */
#define DT 0.001

/**
 * @brief printf-style format string for constructing a CelesTrak GP/TLE
 *        request URL. Requires exactly one unsigned integer NORAD catalog
 *        ID (%u), substituted at call time via snprintf().
 *
 * Units: N/A (format string)
 *
 * Example usage:
 * @code
 *     char url[256];
 *     snprintf(url, sizeof(url), CELESTRAK_URL_FMT, norad_id);
 * @endcode
 */
#define CELESTRAK_URL_FMT "https://celestrak.org/NORAD/elements/gp.php?CATNR=%u&FORMAT=tle"

#endif /* CONSTANTS_H */
