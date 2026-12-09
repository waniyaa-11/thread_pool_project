/*
 * demo.c - A small, visible run of the thread pool for the live demo.
 *
 * CS-330 Operating Systems - Semester Project, Topic 01: Thread Pools and OpenMP
 *
 * Usage:  ./demo [workers] [tasks] [queue_capacity]     (defaults: 3 10 4)
 *
 * Every task counts the primes in its own slice of numbers and prints when it
 * starts and finishes, and which worker thread ran it. With a bounded queue
 * you can also watch the main thread block when the queue is full.
 */
#define _POSIX_C_SOURCE 200809L

#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

#include "threadpool.h"
#include "timer.h"
#include "workload.h"

static double g_start;

/* Give each worker thread a small readable number (W1, W2, ...) the first
 * time it runs a task, and count the tasks each one runs. pthread_self()
 * values are long and hard to read on a slide. */
static pthread_mutex_t g_name_lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_t g_known[64];
static int g_nknown;
static int g_tasks_run[65];          /* g_tasks_run[w] = tasks run by Ww */

static int worker_number(void)
{
    pthread_t me = pthread_self();
    int id = 0;
    pthread_mutex_lock(&g_name_lock);
    for (int i = 0; i < g_nknown && id == 0; i++)
        if (pthread_equal(g_known[i], me))
            id = i + 1;
    if (id == 0 && g_nknown < 64) {
        g_known[g_nknown] = me;
        id = ++g_nknown;
    }
    g_tasks_run[id]++;
    pthread_mutex_unlock(&g_name_lock);
    return id;
}

typedef struct {
    int      id;
    uint64_t lo, hi;
    uint64_t primes;
} job_t;

static void job_task(void *arg)
{
    job_t *j = arg;
    int w = worker_number();
    printf("[%6.3f s]   W%d  starts task %2d  (numbers %llu..%llu)\n",
           now_seconds() - g_start, w, j->id, (unsigned long long)j->lo,
           (unsigned long long)j->hi - 1);
    j->primes = count_primes_range(j->lo, j->hi);
    printf("[%6.3f s]   W%d  done   task %2d  -> %llu primes\n",
           now_seconds() - g_start, w, j->id, (unsigned long long)j->primes);
}

int main(int argc, char **argv)
{
    int workers  = argc > 1 ? atoi(argv[1]) : 3;
    int ntasks   = argc > 2 ? atoi(argv[2]) : 10;
    int capacity = argc > 3 ? atoi(argv[3]) : 4;
    if (workers < 1 || workers > 64 || ntasks < 1 || ntasks > 1000 ||
        capacity < 0) {
        fprintf(stderr, "usage: %s [workers 1-64] [tasks 1-1000] "
                        "[queue capacity, 0 = unbounded]\n", argv[0]);
        return 1;
    }
    setvbuf(stdout, NULL, _IOLBF, 0);   /* print each line immediately */

    const uint64_t per_task = 1000000;  /* numbers per task (~0.1-0.5 s each) */
    job_t *jobs = calloc((size_t)ntasks, sizeof *jobs);
    if (!jobs)
        return 1;

    printf("Thread pool demo: %d workers, %d tasks, queue capacity %d%s\n\n",
           workers, ntasks, capacity, capacity == 0 ? " (unbounded)" : "");
    g_start = now_seconds();
    threadpool_t *pool = tp_create(workers, (size_t)capacity);
    if (!pool) {
        fprintf(stderr, "could not create pool\n");
        return 1;
    }

    for (int i = 0; i < ntasks; i++) {
        jobs[i].id = i + 1;
        jobs[i].lo = 2 + (uint64_t)i * per_task;
        jobs[i].hi = jobs[i].lo + per_task;
        double t0 = now_seconds();
        tp_submit(pool, job_task, &jobs[i]);
        double waited = now_seconds() - t0;
        printf("[%6.3f s] main submitted task %2d%s\n", now_seconds() - g_start,
               i + 1, waited > 0.005 ? "   (had to wait: queue was full)" : "");
    }

    printf("[%6.3f s] main waits for all tasks (tp_wait)\n",
           now_seconds() - g_start);
    tp_wait(pool);

    uint64_t total = 0;
    for (int i = 0; i < ntasks; i++)
        total += jobs[i].primes;

    tp_stats_t st;
    tp_get_stats(pool, &st);
    printf("\nAll done in %.3f s. Total primes = %llu\n", now_seconds() - g_start,
           (unsigned long long)total);
    printf("Tasks run by each worker:");
    for (int w = 1; w <= g_nknown; w++)
        printf("  W%d=%d", w, g_tasks_run[w]);
    printf("\nLongest the queue ever got: %zu (capacity %d)\n",
           st.max_queue_len, capacity);
    free(st.per_worker);

    tp_destroy(pool, TP_GRACEFUL);
    free(jobs);
    return 0;
}
