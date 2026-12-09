/*
 * timer.h - Wall-clock timer used for all measurements.
 *
 * CLOCK_MONOTONIC never jumps backwards (unlike the time of day), so it is the
 * right clock for measuring elapsed time. We measure wall-clock time, not CPU
 * time, because speedup is about how long the user waits.
 *
 * Every .c file that includes this header defines _POSIX_C_SOURCE before its
 * first #include so that clock_gettime() is declared under -std=c11.
 */
#ifndef TIMER_H
#define TIMER_H

#include <time.h>

static inline double now_seconds(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec * 1e-9;
}

#endif /* TIMER_H */
