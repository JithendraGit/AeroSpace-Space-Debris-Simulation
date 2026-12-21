#ifndef TYPES_H
#define TYPES_H

#include <stdint.h>

/**
 * @file types.h
 * @brief Core data structures shared across every module of the space
 *        debris reentry simulation engine.
 *
 * All physical quantities are expressed in SI base units (meters, seconds,
 * kg, radians) unless a field name carries an explicit unit suffix (e.g.
 * _km, _deg). This header has no dependency on constants.h.
 */

/**
 * @brief A generic 3-dimensional Cartesian vector.
 *
 * Used to represent position, velocity, or acceleration depending on
 * context (see the units documented on each field where this type is
 * used), always expressed in an Earth-Centered Inertial (ECI) frame
 * unless otherwise documented at the call site.
 */
typedef struct {
    double x; /**< X-axis component */
    double y; /**< Y-axis component */
    double z; /**< Z-axis component */
} Vector3D;

/**
 * @brief Full orbital state of a body at a single instant in time.
 *
 * Represents the minimal state required to propagate the equations of
 * motion under the perturbed two-body force model (point-mass gravity +
 * atmospheric drag + J2 oblateness).
 */
typedef struct {
    Vector3D r; /**< Position vector in the ECI frame. Units: meters */
    Vector3D v; /**< Velocity vector in the ECI frame. Units: m/s */
} StateVector;

/**
 * @brief Physical properties of a debris object relevant to force
 *        modeling.
 *
 * These properties feed directly into the atmospheric drag acceleration
 * term:
 *     a_drag = -0.5 * rho * |v_rel| * (C_d * A / m) * v_rel
 */
typedef struct {
    double m;           /**< Mass of the debris object. Units: kg */
    double A;            /**< Cross-sectional area exposed to the atmosphere. Units: m^2 */
    double C_d;           /**< Dimensionless drag coefficient. Units: dimensionless */
    uint32_t norad_id;    /**< NORAD catalog ID identifying the object. */
} DebrisProperties;

/**
 * @brief A single recorded telemetry sample produced during propagation.
 *
 * One Telemetry record is logged per output step (not necessarily every
 * RK4 substep) to build the trajectory history and reentry impact
 * corridor used for downstream analysis and reporting.
 */
typedef struct {
    double t;             /**< Simulation elapsed time since epoch. Units: seconds */
    Vector3D r;           /**< Position vector in the ECI frame. Units: meters */
    Vector3D v;           /**< Velocity vector in the ECI frame. Units: m/s */
    double altitude_km;   /**< Altitude above the WGS84 ellipsoid. Units: kilometers */
    double speed_kms;     /**< Magnitude of the velocity vector. Units: km/s */
    double accel_ms2;     /**< Magnitude of net acceleration. Units: m/s^2 */
} Telemetry;

/**
 * @brief Classical Keplerian orbital elements, as parsed from a Two-Line
 *        Element (TLE) set.
 *
 * Used as the input to Keplerian-to-Cartesian conversion to compute the
 * initial StateVector at epoch (no SGP4 propagation is performed).
 */
typedef struct {
    double inclination_rad;   /**< Orbital inclination. Units: radians */
    double raan_rad;          /**< Right ascension of the ascending node. Units: radians */
    double eccentricity;      /**< Orbital eccentricity. Units: dimensionless */
    double argp_rad;          /**< Argument of perigee. Units: radians */
    double mean_anomaly_rad;  /**< Mean anomaly at epoch. Units: radians */
    double mean_motion_rad_s; /**< Mean motion (angular rate). Units: radians/second */
    double epoch_jd;          /**< Epoch of the elements, Julian Date. Units: days */
    uint32_t norad_id;        /**< NORAD catalog ID identifying the object. */
} KeplerianElements;

#endif /* TYPES_H */