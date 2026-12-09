/*
 * tests.c - Correctness and edge-case tests for the thread pool and workload.
 *
 * CS-330 Operating Systems - Semester Project, Topic 01: Thread Pools and OpenMP
 *
 * Each test prints PASS or FAIL. The program exits with status 0 only if all
 * tests pass, so `make test` fails loudly if something breaks.
 */
#define _POSIX_C_SOURCE 200809L

#include <omp.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#include "threadpool.h"
#include "timer.h"
#include "workload.h"

static int g_failed = 0;
static int g_run = 0;

#define CHECK(cond, name)                                                    \
    do {                                                                     \
        g_run++;                                                             \
        if (cond) {                                                          \
            printf("  PASS  %s\n", name);                                    \
        } else {                                                             \
            printf("  FAIL  %s   (%s:%d)\n", name, __FILE__, __LINE__);      \
            g_failed++;                                                      \
        }                                                                    \
    } while (0)

/* Sleep for `ms` milliseconds (used to make timing-dependent tests reliable). */
static void sleep_ms(long ms)
{
    struct timespec ts = {ms / 1000, (ms % 1000) * 1000000L};
    nanosleep(&ts, NULL);
}

/* ---- task functions used by the tests ---------------------------------- */

static atomic_int g_counter;

static void inc_task(void *arg)
{
    (void)arg;
    atomic_fetch_add(&g_counter, 1);
}

static void slow_inc_task(void *arg)
{
    sleep_ms((long)(intptr_t)arg);
    atomic_fetch_add(&g_counter, 1);
}

/* Records the order in which tasks ran (only safe with ONE worker). */
static int g_order[100];
static int g_order_len;
static void record_task(void *arg)
{
    g_order[g_order_len++] = (int)(intptr_t)arg;
}

/* A task that submits more tasks: work that discovers more work. */
static threadpool_t *g_pool_for_nested;
static void spawner_task(void *arg)
{
    int children = (int)(intptr_t)arg;
    for (int i = 0; i < children; i++)
        tp_submit(g_pool_for_nested, inc_task, NULL);
    atomic_fetch_add(&g_counter, 1);
}

/* Tracks the most tasks that were ever running at the same moment. */
static atomic_int g_running, g_max_running;
static void concurrency_task(void *arg)
{
    (void)arg;
    int now = atomic_fetch_add(&g_running, 1) + 1;
    int old = atomic_load(&g_max_running);
    while (now > old && !atomic_compare_exchange_weak(&g_max_running, &old, now))
        ;
    sleep_ms(50);
    atomic_fetch_sub(&g_running, 1);
}

/* ---- tests -------------------------------------------------------------- */

static void test_bad_arguments(void)
{
    printf("\n[1] Invalid arguments\n");
    CHECK(tp_create(0, 0) == NULL, "tp_create(0 threads) is rejected");
    CHECK(tp_create(-3, 0) == NULL, "tp_create(negative threads) is rejected");
    threadpool_t *p = tp_create(2, 0);
    CHECK(p != NULL, "tp_create(2 threads) succeeds");
    CHECK(tp_submit(p, NULL, NULL) == -1, "tp_submit(NULL function) is rejected");
    CHECK(tp_submit(NULL, inc_task, NULL) == -1, "tp_submit(NULL pool) is rejected");
    tp_wait(NULL);      /* must not crash */
    tp_destroy(NULL, TP_GRACEFUL);
    tp_destroy(p, TP_GRACEFUL);
}

static void test_wait_with_no_tasks(void)
{
    printf("\n[2] tp_wait() with an empty queue\n");
    threadpool_t *p = tp_create(4, 0);
    double t0 = now_seconds();
    tp_wait(p);
    CHECK(now_seconds() - t0 < 0.5, "returns immediately when nothing was submitted");
    tp_destroy(p, TP_GRACEFUL);
}

static void test_many_tasks_run_once(void)
{
    printf("\n[3] 100000 tiny tasks, 8 workers\n");
    atomic_store(&g_counter, 0);
    threadpool_t *p = tp_create(8, 0);
    for (int i = 0; i < 100000; i++)
        tp_submit(p, inc_task, NULL);
    tp_wait(p);
    CHECK(atomic_load(&g_counter) == 100000, "every task ran exactly once");
    tp_stats_t st;
    tp_get_stats(p, &st);
    size_t sum = 0;
    for (int i = 0; i < st.num_threads; i++)
        sum += st.per_worker[i];
    CHECK(st.submitted == 100000 && st.completed == 100000 && sum == 100000,
          "statistics agree: submitted = completed = sum over workers");
    free(st.per_worker);
    tp_destroy(p, TP_GRACEFUL);
}

static void test_fifo_single_worker(void)
{
    printf("\n[4] One worker runs tasks in FIFO order\n");
    threadpool_t *p = tp_create(1, 0);
    g_order_len = 0;
    for (int i = 0; i < 50; i++)
        tp_submit(p, record_task, (void *)(intptr_t)i);
    tp_wait(p);
    int ok = (g_order_len == 50);
    for (int i = 0; ok && i < 50; i++)
        ok = (g_order[i] == i);
    CHECK(ok, "tasks ran in the order they were submitted");
    tp_destroy(p, TP_GRACEFUL);
}

static void test_more_threads_than_tasks(void)
{
    printf("\n[5] 16 workers, only 3 tasks\n");
    atomic_store(&g_counter, 0);
    threadpool_t *p = tp_create(16, 0);
    for (int i = 0; i < 3; i++)
        tp_submit(p, inc_task, NULL);
    tp_wait(p);
    CHECK(atomic_load(&g_counter) == 3, "all 3 tasks ran, idle workers did no harm");
    tp_destroy(p, TP_GRACEFUL);
}

static void test_tasks_really_run_in_parallel(void)
{
    printf("\n[6] Workers really run at the same time\n");
    atomic_store(&g_running, 0);
    atomic_store(&g_max_running, 0);
    threadpool_t *p = tp_create(4, 0);
    double t0 = now_seconds();
    for (int i = 0; i < 8; i++)
        tp_submit(p, concurrency_task, NULL);
    tp_wait(p);
    double el = now_seconds() - t0;
    printf("        8 tasks x 50 ms on 4 workers took %.0f ms, "
           "max running at once = %d\n", el * 1000, atomic_load(&g_max_running));
    CHECK(atomic_load(&g_max_running) == 4, "exactly 4 tasks ran concurrently");
    CHECK(el < 0.35, "8 x 50 ms finished in about 2 x 50 ms, not 8 x 50 ms");
    tp_destroy(p, TP_GRACEFUL);
}

static void test_reuse_after_wait(void)
{
    printf("\n[7] Pool can be reused after tp_wait()\n");
    atomic_store(&g_counter, 0);
    threadpool_t *p = tp_create(3, 0);
    for (int round = 0; round < 5; round++) {
        for (int i = 0; i < 100; i++)
            tp_submit(p, inc_task, NULL);
        tp_wait(p);
    }
    CHECK(atomic_load(&g_counter) == 500, "5 rounds of 100 tasks = 500");
    tp_destroy(p, TP_GRACEFUL);
}

static void test_nested_submit(void)
{
    printf("\n[8] Tasks that submit more tasks\n");
    atomic_store(&g_counter, 0);
    threadpool_t *p = tp_create(4, 0);
    g_pool_for_nested = p;
    for (int i = 0; i < 10; i++)
        tp_submit(p, spawner_task, (void *)(intptr_t)10);
    tp_wait(p);
    CHECK(atomic_load(&g_counter) == 10 + 10 * 10,
          "tp_wait() also waited for the 100 child tasks");
    tp_destroy(p, TP_GRACEFUL);
}

static void test_bounded_queue(void)
{
    printf("\n[9] Bounded queue (capacity 2) blocks the submitter\n");
    atomic_store(&g_counter, 0);
    threadpool_t *p = tp_create(1, 2);
    double t0 = now_seconds();
    /* 1 running + 2 queued fit at once; the other 3 submits must wait. */
    for (int i = 0; i < 6; i++)
        tp_submit(p, slow_inc_task, (void *)(intptr_t)40);
    double submit_time = now_seconds() - t0;
    tp_wait(p);
    tp_stats_t st;
    tp_get_stats(p, &st);
    printf("        submitting 6 tasks took %.0f ms, max queue length = %zu\n",
           submit_time * 1000, st.max_queue_len);
    CHECK(st.max_queue_len <= 2, "queue never held more than 2 tasks");
    CHECK(submit_time > 0.08, "tp_submit() blocked while the queue was full");
    CHECK(atomic_load(&g_counter) == 6, "all 6 tasks still ran");
    free(st.per_worker);
    tp_destroy(p, TP_GRACEFUL);
}

static void test_graceful_shutdown(void)
{
    printf("\n[10] Graceful shutdown finishes queued tasks\n");
    atomic_store(&g_counter, 0);
    threadpool_t *p = tp_create(2, 0);
    for (int i = 0; i < 20; i++)
        tp_submit(p, slow_inc_task, (void *)(intptr_t)5);
    tp_destroy(p, TP_GRACEFUL);      /* no tp_wait() first */
    CHECK(atomic_load(&g_counter) == 20, "all 20 queued tasks ran before exit");
}

static void test_immediate_shutdown(void)
{
    printf("\n[11] Immediate shutdown drops queued tasks\n");
    atomic_store(&g_counter, 0);
    threadpool_t *p = tp_create(1, 0);
    for (int i = 0; i < 20; i++)
        tp_submit(p, slow_inc_task, (void *)(intptr_t)30);
    sleep_ms(10);                    /* let the first task start */
    tp_destroy(p, TP_IMMEDIATE);
    int ran = atomic_load(&g_counter);
    printf("        %d of 20 tasks ran\n", ran);
    CHECK(ran >= 1 && ran < 20, "the running task finished, the rest were dropped");
}

static void test_submit_after_shutdown(void)
{
    printf("\n[12] Submitting while the pool shuts down is refused\n");
    /* A task that tries to submit during shutdown must get -1, not hang. */
    atomic_store(&g_counter, 0);
    threadpool_t *p = tp_create(1, 0);
    g_pool_for_nested = p;
    tp_submit(p, slow_inc_task, (void *)(intptr_t)30);
    tp_submit(p, spawner_task, (void *)(intptr_t)5);
    tp_destroy(p, TP_GRACEFUL);
    /* slow task (1) + spawner itself (1); its 5 children were refused */
    CHECK(atomic_load(&g_counter) == 2, "children submitted during shutdown were refused");
}

static void test_primes(void)
{
    printf("\n[13] Prime counting edge cases and known values\n");
    CHECK(count_primes_range(0, 0) == 0, "empty range [0,0) has 0 primes");
    CHECK(count_primes_range(0, 2) == 0, "0 and 1 are not prime");
    CHECK(count_primes_range(2, 3) == 1, "2 is prime");
    CHECK(count_primes_range(5, 3) == 0, "reversed range (lo > hi) gives 0");
    CHECK(is_prime(3) && is_prime(97) && !is_prime(91) && !is_prime(1),
          "is_prime on 3, 97, 91 = 7*13, 1");
    CHECK(is_prime(1000003) && !is_prime(1000001),
          "is_prime(1000003) yes, 1000001 = 101*9901 no");
    CHECK(count_primes_range(2, 101) == 25, "25 primes below 101");
    CHECK(count_primes_range(2, 1000000) == 78498, "78498 primes below 10^6");
}

static void test_chunking(void)
{
    printf("\n[14] Chunking covers the range with no gaps or overlaps\n");
    uint64_t tests[][3] = {{2, 1000, 7}, {2, 10, 64}, {2, 3, 1}, {2, 1000000, 256}};
    int ok = 1;
    for (int t = 0; t < 4; t++) {
        uint64_t lo = tests[t][0], hi = tests[t][1], c = tests[t][2];
        uint64_t expect = lo, total = 0;
        for (uint64_t i = 0; i < c; i++) {
            uint64_t a, b;
            chunk_bounds(lo, hi, c, i, &a, &b);
            if (a != expect || b < a)
                ok = 0;
            expect = b;
            total += count_primes_range(a, b);
        }
        if (expect != hi || total != count_primes_range(lo, hi))
            ok = 0;
    }
    CHECK(ok, "7, 64 (more chunks than numbers), 1 and 256 chunks all correct");
}

/* Same answer from the pool, from OpenMP and from serial code. */
typedef struct { uint64_t lo, hi, result; } part_t;
static void part_task(void *arg)
{
    part_t *p = arg;
    p->result = count_primes_range(p->lo, p->hi);
}

static void test_pool_vs_openmp(void)
{
    printf("\n[15] Pool, OpenMP and serial code agree\n");
    const uint64_t N = 500000, C = 50;
    part_t parts[50];
    threadpool_t *pool = tp_create(4, 0);
    for (uint64_t i = 0; i < C; i++) {
        chunk_bounds(2, N, C, i, &parts[i].lo, &parts[i].hi);
        tp_submit(pool, part_task, &parts[i]);
    }
    tp_wait(pool);
    uint64_t pool_total = 0;
    for (uint64_t i = 0; i < C; i++)
        pool_total += parts[i].result;
    tp_destroy(pool, TP_GRACEFUL);

    uint64_t omp_total = 0;
    long long n = (long long)N;
#pragma omp parallel for num_threads(4) schedule(dynamic, 1000) reduction(+ : omp_total)
    for (long long x = 2; x < n; x++)
        omp_total += (uint64_t)is_prime((uint64_t)x);

    uint64_t serial = count_primes_range(2, N);
    printf("        serial = %llu, pool = %llu, OpenMP = %llu\n",
           (unsigned long long)serial, (unsigned long long)pool_total,
           (unsigned long long)omp_total);
    CHECK(serial == 41538 && pool_total == serial && omp_total == serial,
          "all three give 41538 primes below 500000");
}

int main(void)
{
    printf("Thread pool / workload tests\n");
    test_bad_arguments();
    test_wait_with_no_tasks();
    test_many_tasks_run_once();
    test_fifo_single_worker();
    test_more_threads_than_tasks();
    test_tasks_really_run_in_parallel();
    test_reuse_after_wait();
    test_nested_submit();
    test_bounded_queue();
    test_graceful_shutdown();
    test_immediate_shutdown();
    test_submit_after_shutdown();
    test_primes();
    test_chunking();
    test_pool_vs_openmp();

    printf("\n%d checks, %d passed, %d failed\n", g_run, g_run - g_failed,
           g_failed);
    return g_failed ? 1 : 0;
}
