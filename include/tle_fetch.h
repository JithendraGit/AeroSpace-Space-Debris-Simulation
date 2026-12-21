#ifndef TLE_FETCH_H
#define TLE_FETCH_H

#include <stdint.h>
#include "types.h"

/**
 * @brief Result/status codes for TLE acquisition and parsing operations.
 *
 * Every TLE-related function in this module returns one of these instead of
 * a bare int, so call sites can branch on failure mode (e.g. "try the file
 * fallback" vs. "abort, the file fallback also failed") without guessing.
 */
typedef enum {
    TLE_FETCH_OK = 0,              /**< Operation succeeded; output struct is valid. */
    TLE_FETCH_CURL_INIT_FAILED,    /**< curl_easy_init() returned NULL. */
    TLE_FETCH_NETWORK_ERROR,       /**< Transport-level failure or non-200 HTTP status. */
    TLE_FETCH_MALFORMED_RESPONSE,  /**< Response/file did not contain a valid "1 "/"2 " line pair. */
    TLE_FETCH_FILE_NOT_FOUND,      /**< Local fallback file could not be opened. */
    TLE_FETCH_PARSE_ERROR          /**< Line pair found but failed column/checksum validation. */
} TleFetchStatus;

/**
 * @brief Attempts to download the current two-line element set for a NORAD ID from CelesTrak.
 *
 * Builds a request URL from CELESTRAK_URL_FMT (constants.h), issues an HTTPS GET via
 * libcurl's easy interface with a custom User-Agent, and parses the response body.
 * Any failure along the way (curl init, transport error, non-200 status, unparsable
 * body) is reported via the return code and out_elements is left untouched -- the
 * caller is expected to fall back to tle_fetch_from_file() in that case.
 *
 * @param norad_id      NORAD catalog number to request.
 * @param out_elements  Output: populated on TLE_FETCH_OK, untouched otherwise.
 * @return TleFetchStatus TLE_FETCH_OK on success, an error code otherwise.
 */
TleFetchStatus tle_fetch_live(uint32_t norad_id, KeplerianElements *out_elements);

/**
 * @brief Loads and parses a two-line element set from a local text file.
 *
 * Reads the file line by line looking for the first line beginning with "1 "
 * immediately followed by a line beginning with "2 ", then parses that pair.
 * A leading title line (as CelesTrak/Space-Track files typically include) is
 * simply skipped since it does not match either prefix. This is the mandatory
 * fallback path when tle_fetch_live() fails, and is also used directly when
 * the user supplies a filepath override on the command line.
 *
 * @param filepath      Path to the local TLE file.
 * @param out_elements  Output: populated on TLE_FETCH_OK, untouched otherwise.
 * @return TleFetchStatus TLE_FETCH_OK on success, an error code otherwise.
 */
TleFetchStatus tle_fetch_from_file(const char *filepath, KeplerianElements *out_elements);

/**
 * @brief Parses a raw TLE line pair into a KeplerianElements struct.
 *
 * Performs fixed-column field extraction per the standard NORAD TLE format,
 * validates the embedded mod-10 checksum on each line and cross-checks the
 * NORAD ID between lines 1 and 2, converts all angles from degrees to
 * radians, mean motion from rev/day to rad/s, and the two-digit-year +
 * fractional-day-of-year epoch to a Julian Date.
 *
 * @param line1         TLE line 1, at least 69 characters, no trailing newline required.
 * @param line2         TLE line 2, at least 69 characters, no trailing newline required.
 * @param out_elements  Output: populated on TLE_FETCH_OK, untouched otherwise.
 * @return TleFetchStatus TLE_FETCH_OK on success, TLE_FETCH_PARSE_ERROR otherwise.
 */
TleFetchStatus tle_parse_lines(const char *line1, const char *line2, KeplerianElements *out_elements);

#endif /* TLE_FETCH_H */