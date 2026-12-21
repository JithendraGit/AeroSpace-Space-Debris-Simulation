#include "tle_fetch.h"
#include "constants.h"

#include <curl/curl.h>
#include <ctype.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/*
 * DESIGN NOTE: PI and SECONDS_PER_DAY are not part of the locked constants.h
 * contract described in this project's interface (only MU, R_EARTH, J2, RHO0,
 * H_SCALE, KARMAN_LINE_M, DT, CELESTRAK_URL_FMT were specified). They are
 * needed here purely for TLE unit conversion (deg->rad, rev/day->rad/s), so
 * they are defined locally rather than assumed to exist elsewhere. Also note:
 * M_PI is NOT reliably available under MinGW when compiling in strict C11
 * mode, so a local constant sidesteps that portability trap entirely. If
 * constants.h already defines equivalents, prefer those instead and delete
 * these two lines.
 */
static const double PI = 3.14159265358979323846;
static const double SECONDS_PER_DAY = 86400.0;

#define TLE_LINE_MIN_LEN 69      /**< A valid TLE line must have at least this many columns (incl. checksum). */
#define TLE_FIELD_BUF_LEN 32     /**< Scratch buffer size for extracted fixed-width fields. */

/**
 * @brief Growable in-memory buffer used to accumulate libcurl's response body.
 */
typedef struct {
    char *data;   /**< Heap-allocated, NUL-terminated response bytes. */
    size_t size;  /**< Number of valid bytes in data, excluding the terminator. */
} CurlResponseBuffer;

/**
 * @brief libcurl write callback: appends received bytes into a CurlResponseBuffer.
 *
 * @param contents  Pointer to the newly received chunk.
 * @param size      Size of each element (per libcurl convention, always 1).
 * @param nmemb     Number of elements.
 * @param userp     Pointer to the CurlResponseBuffer being filled.
 * @return size_t   Number of bytes actually handled; returning less than
 *                   size*nmemb signals an error to libcurl and aborts the transfer.
 */
static size_t tle_curl_write_callback(void *contents, size_t size, size_t nmemb, void *userp) {
    size_t chunk_len = size * nmemb;
    CurlResponseBuffer *buf = (CurlResponseBuffer *)userp;

    char *grown = realloc(buf->data, buf->size + chunk_len + 1);
    if (grown == NULL) {
        return 0; /* Out of memory: abort the transfer. */
    }

    buf->data = grown;
    memcpy(&buf->data[buf->size], contents, chunk_len);
    buf->size += chunk_len;
    buf->data[buf->size] = '\0';

    return chunk_len;
}

/**
 * @brief Extracts a fixed-width substring field from a TLE line and NUL-terminates it.
 *
 * TLE fields are defined by 1-indexed column ranges per the NORAD spec. This
 * helper converts to a 0-indexed offset, copies `length` bytes, and appends a
 * terminator so the result can be handed straight to strtod()/strtol().
 *
 * @param line                 Source line, must have >= start_col_1indexed + length - 1 valid bytes.
 * @param start_col_1indexed   1-indexed starting column, per the TLE format spec.
 * @param length               Number of characters to extract.
 * @param out_buf              Destination buffer, must be at least length + 1 bytes.
 */
static void tle_extract_field(const char *line, int start_col_1indexed, int length, char *out_buf) {
    memcpy(out_buf, line + (start_col_1indexed - 1), (size_t)length);
    out_buf[length] = '\0';
}

/**
 * @brief Computes the standard NORAD mod-10 TLE line checksum.
 *
 * Digits contribute their face value, '-' contributes 1, and every other
 * character (letters, '+', '.', spaces) contributes 0. The sum is taken mod 10.
 *
 * @param line    The line to checksum.
 * @param length  Number of leading characters to include (i.e. columns 1..length),
 *                which excludes the checksum digit itself.
 * @return int    The computed checksum digit, 0-9.
 */
static int tle_line_checksum(const char *line, int length) {
    int sum = 0;
    for (int i = 0; i < length; ++i) {
        char c = line[i];
        if (c >= '0' && c <= '9') {
            sum += (c - '0');
        } else if (c == '-') {
            sum += 1;
        }
    }
    return sum % 10;
}

/**
 * @brief Converts a Gregorian calendar date/time to a Julian Date.
 *
 * Standard algorithm (Vallado, "Fundamentals of Astrodynamics and
 * Applications"), valid for the Gregorian calendar era relevant to all
 * TLE epochs.
 *
 * @param year    Four-digit year.
 * @param month   Month, 1-12.
 * @param day     Day of month, 1-31.
 * @param hour    Hour, 0-23.
 * @param minute  Minute, 0-59.
 * @param second  Seconds, including fractional part.
 * @return double Julian Date.
 */
static double julian_date(int year, int month, int day, int hour, int minute, double second) {
    return 367.0 * (double)year
        - floor(7.0 * ((double)year + floor(((double)month + 9.0) / 12.0)) * 0.25)
        + floor(275.0 * (double)month / 9.0)
        + (double)day + 1721013.5
        + ((second / 60.0 + (double)minute) / 60.0 + (double)hour) / 24.0;
}

/**
 * @brief Converts a TLE epoch (2-digit year + fractional day-of-year) to a Julian Date.
 *
 * Per TLE convention, day-of-year 1.0 corresponds to January 1 at 00:00:00 UTC.
 * Years 57-99 are interpreted as 1957-1999 and years 00-56 as 2000-2056, per the
 * standard Space-Track/NORAD pivot-year convention.
 *
 * @param epoch_year_2digit  Two-digit epoch year as it appears in the TLE.
 * @param epoch_day          Fractional day of year (1.0 = Jan 1, 00:00 UTC).
 * @return double            Julian Date of the epoch.
 */
static double tle_epoch_to_julian_date(int epoch_year_2digit, double epoch_day) {
    int full_year = (epoch_year_2digit < 57) ? (2000 + epoch_year_2digit) : (1900 + epoch_year_2digit);
    double jd_jan1_0h = julian_date(full_year, 1, 1, 0, 0, 0.0);
    return jd_jan1_0h + (epoch_day - 1.0);
}

/**
 * @brief Splits a mutable NUL-terminated buffer into NUL-terminated lines in place.
 *
 * Walks the buffer, overwriting '\r'/'\n' terminators with '\0', and records a
 * pointer to the start of each non-empty line. Avoids relying on strtok_r,
 * which is a POSIX extension not guaranteed to be declared identically across
 * MinGW toolchains/standard modes.
 *
 * @param buffer     Mutable buffer to split (modified in place).
 * @param lines_out  Output array of line-start pointers.
 * @param max_lines  Capacity of lines_out.
 * @return int       Number of lines found (<= max_lines).
 */
static int split_into_lines(char *buffer, char **lines_out, int max_lines) {
    int count = 0;
    char *p = buffer;
    int at_line_start = 1;

    while (*p != '\0' && count < max_lines) {
        if (*p == '\r' || *p == '\n') {
            *p = '\0';
            at_line_start = 1;
        } else if (at_line_start) {
            lines_out[count++] = p;
            at_line_start = 0;
        }
        p++;
    }
    return count;
}

TleFetchStatus tle_parse_lines(const char *line1, const char *line2, KeplerianElements *out_elements) {
    if (strlen(line1) < TLE_LINE_MIN_LEN || strlen(line2) < TLE_LINE_MIN_LEN) {
        return TLE_FETCH_PARSE_ERROR;
    }

    /* Validate embedded checksums first -- catches copy/paste or transmission
       corruption before we trust any of the numeric fields. */
    char checksum_char1 = line1[TLE_LINE_MIN_LEN - 1];
    char checksum_char2 = line2[TLE_LINE_MIN_LEN - 1];
    if (!isdigit((unsigned char)checksum_char1) || !isdigit((unsigned char)checksum_char2)) {
        return TLE_FETCH_PARSE_ERROR;
    }
    if (tle_line_checksum(line1, TLE_LINE_MIN_LEN - 1) != (checksum_char1 - '0')) {
        return TLE_FETCH_PARSE_ERROR;
    }
    if (tle_line_checksum(line2, TLE_LINE_MIN_LEN - 1) != (checksum_char2 - '0')) {
        return TLE_FETCH_PARSE_ERROR;
    }

    char field[TLE_FIELD_BUF_LEN];
    KeplerianElements elements;
    memset(&elements, 0, sizeof(elements));

    /* --- Line 1: NORAD ID (cols 3-7) and epoch (cols 19-32) --- */
    tle_extract_field(line1, 3, 5, field);
    elements.norad_id = (uint32_t)strtoul(field, NULL, 10);

    /* Cross-check NORAD ID against line 2 (cols 3-7) -- guards against a
       caller accidentally pairing lines from two different objects. */
    tle_extract_field(line2, 3, 5, field);
    uint32_t norad_id_line2 = (uint32_t)strtoul(field, NULL, 10);
    if (norad_id_line2 != elements.norad_id) {
        return TLE_FETCH_PARSE_ERROR;
    }

    tle_extract_field(line1, 19, 2, field);
    int epoch_year_2digit = (int)strtol(field, NULL, 10);

    tle_extract_field(line1, 21, 12, field);
    double epoch_day = strtod(field, NULL);

    elements.epoch_jd = tle_epoch_to_julian_date(epoch_year_2digit, epoch_day);

    /* --- Line 2: orbital elements --- */
    tle_extract_field(line2, 9, 8, field);
    elements.inclination_rad = strtod(field, NULL) * (PI / 180.0);

    tle_extract_field(line2, 18, 8, field);
    elements.raan_rad = strtod(field, NULL) * (PI / 180.0);

    /* Eccentricity is stored without the leading "0." (e.g. "0001234" -> 0.0001234). */
    tle_extract_field(line2, 27, 7, field);
    char ecc_buf[10];
    ecc_buf[0] = '0';
    ecc_buf[1] = '.';
    memcpy(&ecc_buf[2], field, 7);
    ecc_buf[9] = '\0';
    elements.eccentricity = strtod(ecc_buf, NULL);

    tle_extract_field(line2, 35, 8, field);
    elements.argp_rad = strtod(field, NULL) * (PI / 180.0);

    tle_extract_field(line2, 44, 8, field);
    elements.mean_anomaly_rad = strtod(field, NULL) * (PI / 180.0);

    tle_extract_field(line2, 53, 11, field);
    double mean_motion_rev_per_day = strtod(field, NULL);
    elements.mean_motion_rad_s = mean_motion_rev_per_day * (2.0 * PI) / SECONDS_PER_DAY;

    *out_elements = elements;
    return TLE_FETCH_OK;
}

TleFetchStatus tle_fetch_live(uint32_t norad_id, KeplerianElements *out_elements) {
    CURL *curl_handle = curl_easy_init();
    if (curl_handle == NULL) {
        return TLE_FETCH_CURL_INIT_FAILED;
    }

    /* ASSUMPTION: CELESTRAK_URL_FMT takes a single integer NORAD-ID placeholder,
       e.g. "https://celestrak.org/NORAD/elements/gp.php?CATNR=%u&FORMAT=TLE".
       Verify this matches the actual macro in constants.h -- if it expects %d
       instead of %u, change the cast below to (int) to keep printf-family
       format checking happy under -Wall/-Wextra. */
    char url[256];
    int url_len = snprintf(url, sizeof(url), CELESTRAK_URL_FMT, (unsigned)norad_id);
    if (url_len < 0 || (size_t)url_len >= sizeof(url)) {
        curl_easy_cleanup(curl_handle);
        return TLE_FETCH_MALFORMED_RESPONSE;
    }

    CurlResponseBuffer response;
    response.data = NULL;
    response.size = 0;

    curl_easy_setopt(curl_handle, CURLOPT_URL, url);
    curl_easy_setopt(curl_handle, CURLOPT_USERAGENT, "ISEF-DebrisReentrySim/1.0 (+educational research project)");
    curl_easy_setopt(curl_handle, CURLOPT_WRITEFUNCTION, tle_curl_write_callback);
    curl_easy_setopt(curl_handle, CURLOPT_WRITEDATA, (void *)&response);
    curl_easy_setopt(curl_handle, CURLOPT_FOLLOWLOCATION, 1L);
    curl_easy_setopt(curl_handle, CURLOPT_TIMEOUT, 10L);
    curl_easy_setopt(curl_handle, CURLOPT_SSL_VERIFYPEER, 1L);

    CURLcode result = curl_easy_perform(curl_handle);

    long http_status = 0;
    curl_easy_getinfo(curl_handle, CURLINFO_RESPONSE_CODE, &http_status);
    curl_easy_cleanup(curl_handle);

    if (result != CURLE_OK || http_status != 200) {
        free(response.data);
        return TLE_FETCH_NETWORK_ERROR;
    }
    if (response.data == NULL || response.size == 0) {
        free(response.data);
        return TLE_FETCH_MALFORMED_RESPONSE;
    }

    /* CelesTrak's TLE-format response is: title line, TLE line 1, TLE line 2. */
    char *lines[8];
    int line_count = split_into_lines(response.data, lines, 8);

    char *line1 = NULL;
    char *line2 = NULL;
    for (int i = 0; i < line_count; ++i) {
        if (line1 == NULL && lines[i][0] == '1' && lines[i][1] == ' ') {
            line1 = lines[i];
        } else if (line1 != NULL && line2 == NULL && lines[i][0] == '2' && lines[i][1] == ' ') {
            line2 = lines[i];
            break;
        }
    }

    if (line1 == NULL || line2 == NULL) {
        free(response.data);
        return TLE_FETCH_MALFORMED_RESPONSE;
    }

    TleFetchStatus parse_status = tle_parse_lines(line1, line2, out_elements);
    free(response.data);
    return parse_status;
}

TleFetchStatus tle_fetch_from_file(const char *filepath, KeplerianElements *out_elements) {
    FILE *fp = fopen(filepath, "r");
    if (fp == NULL) {
        return TLE_FETCH_FILE_NOT_FOUND;
    }

    char raw_line[128];
    char line1[TLE_LINE_MIN_LEN + 8];
    char line2[TLE_LINE_MIN_LEN + 8];
    int have_line1 = 0;
    int have_line2 = 0;

    while (fgets(raw_line, sizeof(raw_line), fp) != NULL) {
        size_t len = strlen(raw_line);
        while (len > 0 && (raw_line[len - 1] == '\n' || raw_line[len - 1] == '\r')) {
            raw_line[--len] = '\0';
        }

        if (!have_line1 && raw_line[0] == '1' && raw_line[1] == ' ') {
            strncpy(line1, raw_line, sizeof(line1) - 1);
            line1[sizeof(line1) - 1] = '\0';
            have_line1 = 1;
        } else if (have_line1 && !have_line2 && raw_line[0] == '2' && raw_line[1] == ' ') {
            strncpy(line2, raw_line, sizeof(line2) - 1);
            line2[sizeof(line2) - 1] = '\0';
            have_line2 = 1;
            break;
        }
    }

    fclose(fp);

    if (!have_line1 || !have_line2) {
        return TLE_FETCH_MALFORMED_RESPONSE;
    }

    return tle_parse_lines(line1, line2, out_elements);
}