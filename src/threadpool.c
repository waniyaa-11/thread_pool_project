/*
 * threadpool.c - A fixed-size thread pool built on POSIX threads.
 *
 * CS-330 Operating Systems - Semester Project, Topic 01: Thread Pools and OpenMP
 *
 * Design (see the report, "Design" section, for the diagram):
 *
 *   tp_submit() ──► [ task | task | task | ... ]  (FIFO linked list)
 *                       ▲ head            tail ▲
 *                       │
 *            worker 0, worker 1, ... worker N-1 take tasks from the head
 *
 * Everything shared (the queue and the counters) is protected by ONE mutex.
 * A single lock is simple and, because each task does a lot of work compared
 * with the few instructions spent holding the lock, it is not a bottleneck
 * for the workloads in this project (see the granularity experiment for the
 * case where it does become one).
 *
 * Three condition variables let threads sleep instead of busy-waiting:
 *   not_empty : a worker waits here when the queue is empty.
 *   not_full  : tp_submit() waits here when a bounded queue is full.
 *   all_done  : tp_wait() waits here until queue_len == 0 and active == 0.
 *
 * Every wait is inside a `while` loop, not an `if`, because pthreads allows
 * spurious wake-ups and because another thread may take the task between the
 * signal and the moment the woken thread re-acquires the mutex.
 */
#define _POSIX_C_SOURCE 200809L

#include "threadpool.h"

#include <pthread.h>
#include <stdlib.h>
#include <string.h>

/* One node of the task queue. */
typedef struct tp_task {
    tp_task_fn      fn;
    void           *arg;
    struct tp_task *next;
} tp_task_t;

/* Each worker gets its own small argument block so it knows its index. */
typedef struct {
    threadpool_t *pool;
    int           id;
} tp_worker_arg_t;

struct threadpool {
    pthread_mutex_t lock;
    pthread_cond_t  not_empty;
    pthread_cond_t  not_full;
    pthread_cond_t  all_done;

    /* FIFO queue: remove at head, insert at tail. */
    tp_task_t *head;
    tp_task_t *tail;
    size_t     queue_len;
    size_t     capacity;      /* 0 = unbounded */

    pthread_t       *threads;
    tp_worker_arg_t *worker_args;
    int              num_threads;

    int              active;   /* tasks currently being executed            */
    int              shutdown; /* set once by tp_destroy(); never cleared   */
    tp_shutdown_mode mode;

    /* statistics (all protected by `lock`) */
    size_t  submitted;
    size_t  completed;
    size_t  dropped;
    size_t  max_queue_len;
    size_t *per_worker;
};

/* ------------------------------------------------------------------------- */
/* Queue helpers. The caller must already hold pool->lock.                   */
/* ------------------------------------------------------------------------- */

static void queue_push(threadpool_t *pool, tp_task_t *t)
{
    t->next = NULL;
    if (pool->tail)
        pool->tail->next = t;
    else
        pool->head = t;
    pool->tail = t;
    pool->queue_len++;
    if (pool->queue_len > pool->max_queue_len)
        pool->max_queue_len = pool->queue_len;
}

static tp_task_t *queue_pop(threadpool_t *pool)
{
    tp_task_t *t = pool->head;
    if (t) {
        pool->head = t->next;
        if (pool->head == NULL)
            pool->tail = NULL;
        pool->queue_len--;
    }
    return t;
}

/* ------------------------------------------------------------------------- */
/* Worker thread                                                             */
/* ------------------------------------------------------------------------- */

/*
 * Main loop of every worker thread:
 *   1. sleep on not_empty until there is a task or the pool shuts down;
 *   2. take the task at the head of the queue;
 *   3. run it WITHOUT holding the lock (so other workers can proceed);
 *   4. update counters and, if this was the last piece of outstanding work,
 *      wake anyone blocked in tp_wait().
 */
static void *worker_main(void *p)
{
    tp_worker_arg_t *self = (tp_worker_arg_t *)p;
    threadpool_t    *pool = self->pool;

    pthread_mutex_lock(&pool->lock);
    for (;;) {
        while (pool->queue_len == 0 && !pool->shutdown)
            pthread_cond_wait(&pool->not_empty, &pool->lock);

        /* Graceful: leave only once the queue is drained.
         * Immediate: tp_destroy() has already emptied the queue, so the
         * same test covers both modes; it is spelled out for clarity. */
        if (pool->shutdown &&
            (pool->queue_len == 0 || pool->mode == TP_IMMEDIATE))
            break;

        tp_task_t *task = queue_pop(pool);
        pool->active++;
        /* A slot just became free: wake one blocked submitter, if any. */
        if (pool->capacity > 0)
            pthread_cond_signal(&pool->not_full);
        pthread_mutex_unlock(&pool->lock);

        task->fn(task->arg);           /* the actual work, lock NOT held */
        free(task);

        pthread_mutex_lock(&pool->lock);
        pool->active--;
        pool->completed++;
        pool->per_worker[self->id]++;
        if (pool->queue_len == 0 && pool->active == 0)
            pthread_cond_broadcast(&pool->all_done);
    }
    pthread_mutex_unlock(&pool->lock);
    return NULL;
}

/* ------------------------------------------------------------------------- */
/* Public API                                                                */
/* ------------------------------------------------------------------------- */

/* Frees the memory of a pool whose threads are no longer running. */
static void pool_free(threadpool_t *pool)
{
    pthread_mutex_destroy(&pool->lock);
    pthread_cond_destroy(&pool->not_empty);
    pthread_cond_destroy(&pool->not_full);
    pthread_cond_destroy(&pool->all_done);
    free(pool->threads);
    free(pool->worker_args);
    free(pool->per_worker);
    free(pool);
}

threadpool_t *tp_create(int num_threads, size_t queue_capacity)
{
    if (num_threads < 1 || num_threads > 4096)
        return NULL;

    threadpool_t *pool = calloc(1, sizeof *pool);
    if (!pool)
        return NULL;

    pool->num_threads = num_threads;
    pool->capacity    = queue_capacity;
    pool->threads     = calloc((size_t)num_threads, sizeof *pool->threads);
    pool->worker_args = calloc((size_t)num_threads, sizeof *pool->worker_args);
    pool->per_worker  = calloc((size_t)num_threads, sizeof *pool->per_worker);
    if (!pool->threads || !pool->worker_args || !pool->per_worker) {
        free(pool->threads);
        free(pool->worker_args);
        free(pool->per_worker);
        free(pool);
        return NULL;
    }

    pthread_mutex_init(&pool->lock, NULL);
    pthread_cond_init(&pool->not_empty, NULL);
    pthread_cond_init(&pool->not_full, NULL);
    pthread_cond_init(&pool->all_done, NULL);

    for (int i = 0; i < num_threads; i++) {
        pool->worker_args[i].pool = pool;
        pool->worker_args[i].id   = i;
        if (pthread_create(&pool->threads[i], NULL, worker_main,
                           &pool->worker_args[i]) != 0) {
            /* Could not start every worker: stop the ones that did start. */
            pthread_mutex_lock(&pool->lock);
            pool->shutdown = 1;
            pthread_cond_broadcast(&pool->not_empty);
            pthread_mutex_unlock(&pool->lock);
            for (int j = 0; j < i; j++)
                pthread_join(pool->threads[j], NULL);
            pool_free(pool);
            return NULL;
        }
    }
    return pool;
}

int tp_submit(threadpool_t *pool, tp_task_fn fn, void *arg)
{
    if (!pool || !fn)
        return -1;

    /* Allocate before taking the lock so the critical section stays short. */
    tp_task_t *task = malloc(sizeof *task);
    if (!task)
        return -1;
    task->fn  = fn;
    task->arg = arg;

    pthread_mutex_lock(&pool->lock);
    /* Bounded queue: block while it is full (producer side of the classic
     * bounded-buffer problem). */
    while (pool->capacity > 0 && pool->queue_len >= pool->capacity &&
           !pool->shutdown)
        pthread_cond_wait(&pool->not_full, &pool->lock);

    if (pool->shutdown) {
        pthread_mutex_unlock(&pool->lock);
        free(task);
        return -1;
    }

    queue_push(pool, task);
    pool->submitted++;
    pthread_cond_signal(&pool->not_empty);   /* wake ONE idle worker */
    pthread_mutex_unlock(&pool->lock);
    return 0;
}

/*
 * NOTE: tp_wait() must not be called from inside a task. That task counts as
 * "active", so the condition below could never become true (deadlock).
 */
void tp_wait(threadpool_t *pool)
{
    if (!pool)
        return;
    pthread_mutex_lock(&pool->lock);
    while (pool->queue_len > 0 || pool->active > 0)
        pthread_cond_wait(&pool->all_done, &pool->lock);
    pthread_mutex_unlock(&pool->lock);
}

void tp_destroy(threadpool_t *pool, tp_shutdown_mode mode)
{
    if (!pool)
        return;

    pthread_mutex_lock(&pool->lock);
    if (pool->shutdown) {   /* another thread is already destroying it */
        pthread_mutex_unlock(&pool->lock);
        return;
    }
    pool->shutdown = 1;
    pool->mode     = mode;

    if (mode == TP_IMMEDIATE) {
        /* Throw away everything that has not started yet. */
        tp_task_t *t;
        while ((t = queue_pop(pool)) != NULL) {
            free(t);
            pool->dropped++;
        }
        if (pool->active == 0)
            pthread_cond_broadcast(&pool->all_done);
    }

    /* Wake every sleeper so it can notice `shutdown`. */
    pthread_cond_broadcast(&pool->not_empty);
    pthread_cond_broadcast(&pool->not_full);
    pthread_mutex_unlock(&pool->lock);

    for (int i = 0; i < pool->num_threads; i++)
        pthread_join(pool->threads[i], NULL);

    pool_free(pool);
}

int tp_get_stats(threadpool_t *pool, tp_stats_t *out)
{
    if (!pool || !out)
        return -1;
    memset(out, 0, sizeof *out);
    out->per_worker = calloc((size_t)pool->num_threads, sizeof *out->per_worker);
    if (!out->per_worker)
        return -1;

    pthread_mutex_lock(&pool->lock);
    out->num_threads   = pool->num_threads;
    out->submitted     = pool->submitted;
    out->completed     = pool->completed;
    out->dropped       = pool->dropped;
    out->max_queue_len = pool->max_queue_len;
    memcpy(out->per_worker, pool->per_worker,
           (size_t)pool->num_threads * sizeof *out->per_worker);
    pthread_mutex_unlock(&pool->lock);
    return 0;
}
