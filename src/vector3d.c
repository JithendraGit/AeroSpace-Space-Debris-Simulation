#include "vector3d.h"
#include <math.h>

/* Numerical-robustness threshold for detecting a zero-magnitude vector in
 * vector3d_normalize(). This is an algorithmic tolerance, not a physical
 * constant, so it is intentionally kept local to this file rather than
 * placed in constants.h. */
static const double VECTOR3D_ZERO_TOLERANCE = 1e-30;

Vector3D vector3d_add(Vector3D a, Vector3D b)
{
    Vector3D result;
    result.x = a.x + b.x;
    result.y = a.y + b.y;
    result.z = a.z + b.z;
    return result;
}

Vector3D vector3d_subtract(Vector3D a, Vector3D b)
{
    Vector3D result;
    result.x = a.x - b.x;
    result.y = a.y - b.y;
    result.z = a.z - b.z;
    return result;
}

Vector3D vector3d_scale(Vector3D v, double scalar)
{
    Vector3D result;
    result.x = v.x * scalar;
    result.y = v.y * scalar;
    result.z = v.z * scalar;
    return result;
}

double vector3d_dot(Vector3D a, Vector3D b)
{
    return (a.x * b.x) + (a.y * b.y) + (a.z * b.z);
}

Vector3D vector3d_cross(Vector3D a, Vector3D b)
{
    Vector3D result;
    result.x = (a.y * b.z) - (a.z * b.y);
    result.y = (a.z * b.x) - (a.x * b.z);
    result.z = (a.x * b.y) - (a.y * b.x);
    return result;
}

double vector3d_magnitude(Vector3D v)
{
    return sqrt(vector3d_dot(v, v));
}

Vector3D vector3d_normalize(Vector3D v)
{
    double mag = vector3d_magnitude(v);

    if (mag < VECTOR3D_ZERO_TOLERANCE) {
        return vector3d_zero();
    }

    return vector3d_scale(v, 1.0 / mag);
}

Vector3D vector3d_zero(void)
{
    Vector3D result;
    result.x = 0.0;
    result.y = 0.0;
    result.z = 0.0;
    return result;
}