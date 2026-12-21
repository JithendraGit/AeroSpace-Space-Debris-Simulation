#include "constants.h"
#include "types.h"
#include "vector3d.h"
#include "kepler_to_state.h"
#include "forces.h"
#include "integrator.h"
#include "tle_fetch.h"

#include <curl/curl.h>
#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/*
 * DESIGN NOTE: the constants below are driver/CLI-level configuration
 * (default target, file paths, logging cadence, safety cap) rather than
 * physical constants, so they live here instead of in constants.h. If your
 * project convention wants ALL #define values centralized regardless of
 * category, move them there instead.
 */
#define DEFAULT_NORAD_ID 25544UL           /**< ISS, used only as a fallback demo target -- swap for your actual debris object of interest. */
#define DEFAULT_FALLBACK_TLE_PATH "data/fallback_tle.txt"
#define OUTPUT_CSV_PATH "output/telemetry.csv"
#define LOG_INTERVAL_STEPS 1000ULL         /**< Log every 1000 RK4 steps = every 1.0 simulated second at DT = 0.001 s. */
#define MAX_SIMULATED_TIME_S (30.0 * 86400.0) /**< 30-day safety window. High-altitude starting TLEs may not decay within this; raise if needed. */

/**
 * @brief Determines whether a CLI argument looks like a filepath rather than a NORAD ID.
 *
 * Treated as a filepath if it contains any of '.', '/', or '\\'; otherwise it
 * is assumed to be a purely numeric NORAD catalog number.
 *
 * @param arg  The raw command-line argument.
 * @return int Non-zero if arg looks like a filepath, zero otherwise.
 */
static int arg_looks_like_filepath(const char *arg) {
    return (strchr(arg, '.') != NULL) || (strchr(arg, '/') != NULL) || (strchr(arg, '\\') != NULL);
}

/**
 * @brief Writes one telemetry sample as a CSV row.
 *
 * Column order: time_s, x, y, z, vx, vy, vz, altitude_km, speed_kms, accel_ms2.
 *
 * @param fp      Open, writable file handle.
 * @param sample  Telemetry sample to write.
 * @return int    0 on success, -1 if the write failed.
 */
static int write_telemetry_row(FILE *fp, const Telemetry *sample) {
    int written = fprintf(fp, "%.6f,%.6f,%.6f,%.6f,%.6f,%.6f,%.6f,%.6f,%.6f,%.6f\n",
        sample->t,
        sample->r.x, sample->r.y, sample->r.z,
        sample->v.x, sample->v.y, sample->v.z,
        sample->altitude_km, sample->speed_kms, sample->accel_ms2);
    return (written > 0) ? 0 : -1;
}

/**
 * @brief Program entry point: acquires a TLE, propagates it through reentry, and logs telemetry.
 *
 * Usage: orbit_sim.exe [NORAD_ID | path/to/tle_file.txt]
 * With no argument: attempts a live CelesTrak fetch for DEFAULT_NORAD_ID, falling
 * back to DEFAULT_FALLBACK_TLE_PATH on any failure.
 * With a numeric argument: uses it as the NORAD ID for the live fetch (same fallback).
 * With an argument containing '.', '/', or '\\': treated as a direct local TLE
 * filepath override, skipping the live fetch entirely.
 *
 * @param argc  Argument count.
 * @param argv  Argument vector.
 * @return int  EXIT_SUCCESS or EXIT_FAILURE.
 */
int main(int argc, char **argv) {
    KeplerianElements elements;
    TleFetchStatus status;

    curl_global_init(CURL_GLOBAL_DEFAULT);

    /* --- TLE acquisition --- */
    if (argc >= 2 && arg_looks_like_filepath(argv[1])) {
        printf("Loading TLE from explicit file override: %s\n", argv[1]);
        status = tle_fetch_from_file(argv[1], &elements);
        if (status != TLE_FETCH_OK) {
            fprintf(stderr, "Fatal: failed to parse TLE from '%s' (status %d).\n", argv[1], (int)status);
            curl_global_cleanup();
            return EXIT_FAILURE;
        }
    } else {
        uint32_t norad_id = (uint32_t)DEFAULT_NORAD_ID;
        if (argc >= 2) {
            unsigned long parsed = strtoul(argv[1], NULL, 10);
            if (parsed == 0UL) {
                fprintf(stderr, "Warning: could not parse '%s' as a NORAD ID; using default %lu.\n",
                    argv[1], (unsigned long)DEFAULT_NORAD_ID);
            } else {
                norad_id = (uint32_t)parsed;
            }
        }

        printf("Attempting live TLE fetch from CelesTrak for NORAD ID %u...\n", (unsigned)norad_id);
        status = tle_fetch_live(norad_id, &elements);
        if (status == TLE_FETCH_OK) {
            printf("Live TLE fetch succeeded.\n");
        } else {
            fprintf(stderr, "Live TLE fetch failed (status %d); falling back to local file '%s'.\n",
                (int)status, DEFAULT_FALLBACK_TLE_PATH);
            status = tle_fetch_from_file(DEFAULT_FALLBACK_TLE_PATH, &elements);
            if (status != TLE_FETCH_OK) {
                fprintf(stderr, "Fatal: fallback TLE file also failed (status %d). Cannot proceed.\n", (int)status);
                curl_global_cleanup();
                return EXIT_FAILURE;
            }
            printf("Fallback TLE file loaded successfully.\n");
        }
    }

    curl_global_cleanup();

    /* --- Debris physical properties ---
       PLACEHOLDER values for a mid-size tracked fragment. These are not derived
       from the TLE (which carries no mass/area/drag data) -- adjust to match
       whatever object you are actually modeling for your ISEF results. */
    DebrisProperties props;
    props.m = 500.0;      /* kg */
    props.A = 1.0;         /* m^2, cross-sectional area */
    props.C_d = 2.2;       /* dimensionless, typical for tumbling debris */
    props.norad_id = elements.norad_id;

    /* --- Initial state from Keplerian elements at TLE epoch --- */
    StateVector state = keplerian_to_state_vector(elements);

    /* --- Open telemetry output (assumes output/ already exists per project layout) --- */
    FILE *csv_fp = fopen(OUTPUT_CSV_PATH, "w");
    if (csv_fp == NULL) {
        fprintf(stderr, "Fatal: could not open '%s' for writing (does the output/ directory exist?).\n", OUTPUT_CSV_PATH);
        return EXIT_FAILURE;
    }
    if (fprintf(csv_fp, "time_s,x_m,y_m,z_m,vx_ms,vy_ms,vz_ms,altitude_km,speed_kms,accel_ms2\n") < 0) {
        fprintf(stderr, "Fatal: could not write CSV header to '%s'.\n", OUTPUT_CSV_PATH);
        fclose(csv_fp);
        return EXIT_FAILURE;
    }

    /* Log the t = 0 initial state before propagating, so the CSV captures the
       full history including the starting point. */
    {
        Vector3D accel0 = compute_total_acceleration(state, props);
        Telemetry sample0 = state_to_telemetry(state, 0.0, accel0);
        if (write_telemetry_row(csv_fp, &sample0) != 0) {
            fprintf(stderr, "Fatal: could not write initial telemetry row.\n");
            fclose(csv_fp);
            return EXIT_FAILURE;
        }
    }

    /* --- Main RK4 propagation loop ---
       Terminates when altitude drops to/below KARMAN_LINE_M (reentry), or when
       the safety iteration cap is hit (orbit did not decay within the window). */
    const uint64_t max_steps = (uint64_t)(MAX_SIMULATED_TIME_S / DT);
    uint64_t progress_interval_steps = (uint64_t)(3600.0 / DT); /* heartbeat roughly every simulated hour */
    if (progress_interval_steps == 0ULL) {
        progress_interval_steps = 1ULL;
    }

    double t = 0.0;
    uint64_t step = 0;
    int reentry_detected = 0;

    printf("Propagating (dt = %.6f s, safety cap = %.1f days)...\n", DT, MAX_SIMULATED_TIME_S / 86400.0);

    while (step < max_steps) {
        step++;
        state = rk4_step(state, props, DT);
        t += DT;

        double altitude_m = vector3d_magnitude(state.r) - R_EARTH;
        int at_reentry = (altitude_m <= KARMAN_LINE_M);
        int at_log_interval = (step % LOG_INTERVAL_STEPS == 0ULL);

        if (at_log_interval || at_reentry) {
            Vector3D accel = compute_total_acceleration(state, props);
            Telemetry sample = state_to_telemetry(state, t, accel);
            if (write_telemetry_row(csv_fp, &sample) != 0) {
                fprintf(stderr, "Fatal: telemetry write failed at step %" PRIu64 ".\n", step);
                fclose(csv_fp);
                return EXIT_FAILURE;
            }
        }

        if (step % progress_interval_steps == 0ULL) {
            printf("  ... t = %.1f s (%.2f days), altitude = %.2f km\n",
                t, t / 86400.0, altitude_m / 1000.0);
            fflush(stdout);
        }

        if (at_reentry) {
            reentry_detected = 1;
            break;
        }
    }

    if (fclose(csv_fp) != 0) {
        fprintf(stderr, "Warning: error closing '%s'; file may be incomplete.\n", OUTPUT_CSV_PATH);
    }

    /* --- Summary --- */
    double final_altitude_km = (vector3d_magnitude(state.r) - R_EARTH) / 1000.0;

    printf("\n=== Simulation Summary ===\n");
    printf("NORAD ID:              %u\n", (unsigned)props.norad_id);
    printf("Total simulated time:  %.3f s (%.3f days)\n", t, t / 86400.0);
    printf("Total integration steps: %" PRIu64 "\n", step);
    printf("Final altitude:        %.3f km\n", final_altitude_km);

    if (reentry_detected) {
        printf("Result: Reentry detected (altitude <= Karman line, %.1f km).\n", KARMAN_LINE_M / 1000.0);
    } else {
        printf("Result: Safety cap reached WITHOUT reentry -- orbit did not decay within the %.1f-day window.\n",
            MAX_SIMULATED_TIME_S / 86400.0);
        printf("        Consider a lower-altitude starting TLE or a longer MAX_SIMULATED_TIME_S.\n");
    }

    printf("Telemetry written to:  %s\n", OUTPUT_CSV_PATH);

    return EXIT_SUCCESS;
}