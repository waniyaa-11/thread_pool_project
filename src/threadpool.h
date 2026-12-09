/*
 * threadpool.h - Public interface of our thread pool.
 *
 * CS-330 Operating Systems - Semester Project, Topic 01: Thread Pools and OpenMP
 *
 * A thread pool keeps a fixed set of worker threads alive and feeds them
 * small units of work ("tasks") through a shared FIFO queue. This avoids the
 * cost of creating and destroying a thread for every piece of work and puts
 * a limit on how many threads run at once (Operating System Concepts,
 * 10th ed., Section 4.5.1 "Thread Pools").
 *
 * Synchronisation inside the pool (see threadpool.c):
 *   - one mutex protects the whole queue and all counters;
 *   - condition variable `not_empty` : workers sleep here while there is no work;
 *   - condition variable `not_full`  : submitters sleep here while a bounded
 *                                      queue is full (back-pressure);
 *   - condition variable `all_done`  : tp_wait() sleeps here until every
 *                                      submitted task has finished.
 */
#ifndef THREADPOOL_H
#define THREADPOOL_H

#include <stddef.h>

/* A task is just a function pointer plus one argument, like pthread_create. */
typedef void (*tp_task_fn)(void *arg);

/* Opaque handle: callers never touch the fields directly. */
typedef struct threadpool threadpool_t;

/* How tp_destroy() treats tasks that are still waiting in the queue. */
typedef enum {
    TP_GRACEFUL  = 0, /* run every queued task, then stop the workers      */
    TP_IMMEDIATE = 1  /* drop queued tasks; only tasks already running finish */
} tp_shutdown_mode;

/* Per-pool statistics, filled in by tp_get_stats(). */
typedef struct {
    int    num_threads;      /* number of worker threads                     */
    size_t submitted;        /* tasks accepted by tp_submit()                */
    size_t completed;        /* tasks that finished running                  */
    size_t dropped;          /* tasks discarded by TP_IMMEDIATE shutdown     */
    size_t max_queue_len;    /* largest queue length ever observed           */
    size_t *per_worker;      /* tasks run by each worker (array of num_threads),
                                caller must free() it                        */
} tp_stats_t;

/*
 * Create a pool with `num_threads` workers.
 * `queue_capacity` = 0 means the queue is unbounded; a positive value makes
 * tp_submit() block while the queue already holds that many tasks.
 * Returns NULL on bad arguments or if memory/threads cannot be created.
 */
threadpool_t *tp_create(int num_threads, size_t queue_capacity);

/*
 * Add a task to the back of the queue and wake one idle worker.
 * Returns 0 on success, -1 if the pool is shutting down or fn is NULL.
 * Blocks if the queue is bounded and full.
 */
int tp_submit(threadpool_t *pool, tp_task_fn fn, void *arg);

/*
 * Block the caller until the queue is empty AND no worker is running a task.
 * The pool stays alive and can be reused afterwards.
 */
void tp_wait(threadpool_t *pool);

/* Stop all workers, join them and free the pool (see tp_shutdown_mode). */
void tp_destroy(threadpool_t *pool, tp_shutdown_mode mode);

/* Copy the pool's counters into *out. Returns 0 on success. */
int tp_get_stats(threadpool_t *pool, tp_stats_t *out);

#endif /* THREADPOOL_H */
