/*
 * workload.c - CPU-heavy job: serial dependency chain + prime counting.
 *
 * CS-330 Operating Systems - Semester Project, Topic 01: Thread Pools and OpenMP
 */
#include "workload.h"

/*
 * Trial division. We deliberately do NOT use a sieve: a sieve is fast and
 * memory-bound, while we want a job that is limited by CPU work so that
 * adding cores can actually help.
 */
int is_prime(uint64_t n)
{
    if (n < 2)
        return 0;
    if (n < 4)
        return 1;               /* 2 and 3 */
    if (n % 2 == 0)
        return 0;
    for (uint64_t d = 3; d * d <= n; d += 2)
        if (n % d == 0)
            return 0;
    return 1;
}

uint64_t count_primes_range(uint64_t lo, uint64_t hi)
{
    uint64_t count = 0;
    for (uint64_t n = lo; n < hi; n++)
        count += (uint64_t)is_prime(n);
    return count;
}

/*
 * One step of a 64-bit linear congruential generator followed by an
 * xorshift. Step k+1 needs the output of step k, so no amount of threads can
 * speed this loop up: it is the "serial fraction" of our program.
 * The constants are Knuth's MMIX LCG constants.
 */
uint64_t serial_chain(uint64_t iterations, uint64_t seed)
{
    uint64_t x = seed;
    for (uint64_t i = 0; i < iterations; i++) {
        x = x * 6364136223846793005ULL + 1442695040888963407ULL;
        x ^= x >> 29;
    }
    return x;
}

/*
 * Chunk i covers [lo + i*len/chunks, lo + (i+1)*len/chunks). Computing both
 * ends with the same formula guarantees the chunks touch without gaps or
 * overlaps, and spreads the remainder evenly when len % chunks != 0.
 */
void chunk_bounds(uint64_t lo, uint64_t hi, uint64_t chunks, uint64_t index,
                  uint64_t *out_lo, uint64_t *out_hi)
{
    uint64_t len = (hi > lo) ? hi - lo : 0;
    if (chunks == 0)
        chunks = 1;
    *out_lo = lo + (len * index) / chunks;
    *out_hi = lo + (len * (index + 1)) / chunks;
}
