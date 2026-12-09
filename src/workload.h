/*
 * workload.h - The CPU-heavy job used to compare the thread pool with OpenMP.
 *
 * CS-330 Operating Systems - Semester Project, Topic 01: Thread Pools and OpenMP
 *
 * The job has two phases, which is exactly the model behind Amdahl's law:
 *
 *   1. SERIAL phase   - serial_chain(): a chain of steps where every step needs
 *                       the result of the previous one, so it cannot be split
 *                       between threads. It stands in for the parts of real
 *                       programs that are inherently sequential (reading input,
 *                       initialisation, combining results, writing output).
 *
 *   2. PARALLEL phase - count the primes in [2, N] by trial division. The range
 *                       is cut into chunks that can be checked independently.
 *                       Larger numbers cost more to test, so equal-size chunks
 *                       do NOT have equal cost: this makes load balancing
 *                       matter, which is useful for the scheduling experiments.
 */
#ifndef WORKLOAD_H
#define WORKLOAD_H

#include <stdint.h>

/* 1 if n is prime, 0 otherwise (trial division by odd numbers up to sqrt n). */
int is_prime(uint64_t n);

/* Number of primes p with lo <= p < hi. */
uint64_t count_primes_range(uint64_t lo, uint64_t hi);

/* Run `iterations` dependent steps starting from `seed` and return the final
 * value (returned so the compiler cannot remove the loop). */
uint64_t serial_chain(uint64_t iterations, uint64_t seed);

/*
 * Split [lo, hi) into `chunks` nearly equal pieces and return the bounds of
 * piece number `index` (0-based) in *out_lo / *out_hi. If there are more
 * chunks than numbers, some pieces are empty (out_lo == out_hi).
 */
void chunk_bounds(uint64_t lo, uint64_t hi, uint64_t chunks, uint64_t index,
                  uint64_t *out_lo, uint64_t *out_hi);

#endif /* WORKLOAD_H */
