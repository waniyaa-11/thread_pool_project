/*
 * bench.c - Runs the CPU-heavy job serially, with our thread pool and with
 *           OpenMP, and compares the measured speedup with Amdahl's law.
 *
 * CS-330 Operating Systems - Semester Project, Topic 01: Thread Pools and OpenMP
 *
 * Usage:  ./bench [mode] [options]
 *
 * Modes
 *   speedup      (default) CORE REQUIREMENT. For p = 1..P threads: time the
 *                job with the pool and with OpenMP, and print measured speedup
 *                next to the speedup Amdahl's law predicts.
 *   serial       EXTENSION. Vary the serial fraction (0..75 %) at P threads
 *                and compare measured speedup with Amdahl's prediction.
 *   granularity  EXTENSION. Vary the number of tasks (chunks) at P threads to
 *                show the cost of too few and of too many tasks.
 *   schedule     EXTENSION. Compare OpenMP static / dynamic / guided
 *                scheduling on this unevenly loaded job.
 *   all          Run all four modes.
 *
 * Options
 *   -n N   count primes below N               (default 6000000)
 *   -t P   maximum number of threads          (default: number of CPUs)
 *   -s S   serial part, % of 1-thread run time (default 10)
 *   -c C   number of chunks (tasks)           (default 256)
 *   -r R   repetitions per measurement, median is kept (default 3)
 *   -o DIR write CSV files into DIR           (default: results)
 *
 * Amdahl's law (OSC 10th ed., Section 4.2):
 *      speedup(p) <= 1 / ( f + (1 - f) / p )
 * where f is the fraction of the 1-thread run time that is serial.
 */
#define _POSIX_C_SOURCE 200809L

#include <errno.h>
#include <omp.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

#include "threadpool.h"
#include "timer.h"
#include "workload.h"

/* Only so the code can also be tried on Windows (MinGW); Linux skips this. */
#ifdef _WIN32
#include <direct.h>
#define mkdir(path, mode) _mkdir(path)
#endif

#define MAX_REPEATS 15
#define MAX_THREADS 256

/* ------------------------------------------------------------------------- */
/* Configuration                                                             */
/* ------------------------------------------------------------------------- */

typedef struct {
    uint64_t    n;            /* count primes in [2, n)                      */
    int         max_threads;  /* largest thread count to try                 */
    double      serial_pct;   /* wanted serial share of the 1-thread run     */
    uint64_t    chunks;       /* how many tasks the range is cut into         */
    int         repeats;      /* each measurement is repeated, median kept   */
    const char *out_dir;      /* where CSV files go                          */
    uint64_t    chain_iters;  /* serial_chain length (computed by calibrate) */
} config_t;

/* Result of one run of the whole job. */
typedef struct {
    double   serial_s;   /* time spent in the serial phase           */
    double   parallel_s; /* time spent in the parallel phase         */
    double   total_s;    /* serial_s + parallel_s                    */
    uint64_t primes;     /* answer, used to check correctness        */
} run_t;

/*
 * One chunk of the prime range, handed to one thread-pool task.
 * Padded to 64 bytes (one cache line) so that two workers writing the
 * results of neighbouring chunks never write to the same cache line
 * ("false sharing").
 */
typedef struct {
    uint64_t lo, hi;
    uint64_t result;
    char     pad[64 - 3 * sizeof(uint64_t)];
} chunk_t;

static volatile uint64_t g_sink; /* keeps serial_chain's result "used" */

/* ------------------------------------------------------------------------- */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------- */

static int cmp_double(const void *a, const void *b)
{
    double x = *(const double *)a, y = *(const double *)b;
    return (x > y) - (x < y);
}

/* Median of an array (sorts it in place). The median is less sensitive than
 * the mean to one run that was slowed down by another program. */
static double median(double *v, int n)
{
    qsort(v, (size_t)n, sizeof *v, cmp_double);
    return (n % 2) ? v[n / 2] : 0.5 * (v[n / 2 - 1] + v[n / 2]);
}

/* Amdahl's law: best speedup on p processors when a fraction f is serial. */
static double amdahl(double f, int p)
{
    return 1.0 / (f + (1.0 - f) / (double)p);
}

/*
 * Karp-Flatt metric: the serial fraction that would explain the speedup we
 * actually measured. If it grows with p, the loss comes from overhead
 * (locking, thread start-up, uneven load), not from the serial code.
 */
static double karp_flatt(double speedup, int p)
{
    if (p <= 1 || speedup <= 0)
        return 0.0;
    return (1.0 / speedup - 1.0 / p) / (1.0 - 1.0 / p);
}

static chunk_t *make_chunks(uint64_t n, uint64_t chunks)
{
    chunk_t *c = calloc((size_t)chunks, sizeof *c);
    if (!c) {
        fprintf(stderr, "out of memory (%llu chunks)\n",
                (unsigned long long)chunks);
        exit(1);
    }
    for (uint64_t i = 0; i < chunks; i++)
        chunk_bounds(2, n, chunks, i, &c[i].lo, &c[i].hi);
    return c;
}

static FILE *open_csv(const config_t *cfg, const char *name, const char *header)
{
    char path[512];
    if (mkdir(cfg->out_dir, 0755) != 0 && errno != EEXIST)
        return NULL;
    snprintf(path, sizeof path, "%s/%s", cfg->out_dir, name);
    FILE *f = fopen(path, "w");
    if (f) {
        fprintf(f, "%s\n", header);
        printf("  (writing %s)\n", path);
    }
    return f;
}

/* ------------------------------------------------------------------------- */
/* The three ways of running the job                                         */
/* ------------------------------------------------------------------------- */

/* 1. Plain serial code: no pool, no OpenMP. This is T(1) for speedups. */
static run_t run_serial(const config_t *cfg, chunk_t *chunks, uint64_t nchunks)
{
    run_t r;
    double t0 = now_seconds();
    g_sink = serial_chain(cfg->chain_iters, 42);
    double t1 = now_seconds();
    uint64_t total = 0;
    for (uint64_t i = 0; i < nchunks; i++)
        total += count_primes_range(chunks[i].lo, chunks[i].hi);
    double t2 = now_seconds();
    r.serial_s = t1 - t0;
    r.parallel_s = t2 - t1;
    r.total_s = t2 - t0;
    r.primes = total;
    return r;
}

/* Body of one thread-pool task: count the primes of one chunk. */
static void prime_task(void *arg)
{
    chunk_t *c = (chunk_t *)arg;
    c->result = count_primes_range(c->lo, c->hi);
}

/* 2. Our thread pool. The pool is created by the caller and reused, which
 *    is the whole point of a pool: thread creation is not paid per job. */
static run_t run_pool(const config_t *cfg, threadpool_t *pool,
                      chunk_t *chunks, uint64_t nchunks)
{
    run_t r;
    double t0 = now_seconds();
    g_sink = serial_chain(cfg->chain_iters, 42);       /* serial phase  */
    double t1 = now_seconds();
    for (uint64_t i = 0; i < nchunks; i++)            /* parallel phase */
        tp_submit(pool, prime_task, &chunks[i]);
    tp_wait(pool);
    uint64_t total = 0;                                /* reduction     */
    for (uint64_t i = 0; i < nchunks; i++)
        total += chunks[i].result;
    double t2 = now_seconds();
    r.serial_s = t1 - t0;
    r.parallel_s = t2 - t1;
    r.total_s = t2 - t0;
    r.primes = total;
    return r;
}

/* 3. OpenMP over the same chunks. schedule(dynamic,1) hands out one chunk
 *    at a time, which is exactly what our pool does, so the comparison is
 *    fair. The reduction clause gives each thread a private sum. */
static run_t run_omp(const config_t *cfg, int threads,
                     chunk_t *chunks, uint64_t nchunks)
{
    run_t r;
    omp_set_num_threads(threads);
    double t0 = now_seconds();
    g_sink = serial_chain(cfg->chain_iters, 42);
    double t1 = now_seconds();
    uint64_t total = 0;
    long long nc = (long long)nchunks;
#pragma omp parallel for schedule(dynamic, 1) reduction(+ : total)
    for (long long i = 0; i < nc; i++)
        total += count_primes_range(chunks[i].lo, chunks[i].hi);
    double t2 = now_seconds();
    r.serial_s = t1 - t0;
    r.parallel_s = t2 - t1;
    r.total_s = t2 - t0;
    r.primes = total;
    return r;
}

/* Repeat a measurement cfg->repeats times and keep the median of each
 * field. `which`: 0 = serial, 1 = pool, 2 = OpenMP. */
static run_t measure(const config_t *cfg, int which, threadpool_t *pool,
                     int threads, chunk_t *chunks, uint64_t nchunks)
{
    double ser[MAX_REPEATS], par[MAX_REPEATS], tot[MAX_REPEATS];
    run_t r = {0};
    for (int k = 0; k < cfg->repeats; k++) {
        if (which == 0)
            r = run_serial(cfg, chunks, nchunks);
        else if (which == 1)
            r = run_pool(cfg, pool, chunks, nchunks);
        else
            r = run_omp(cfg, threads, chunks, nchunks);
        ser[k] = r.serial_s;
        par[k] = r.parallel_s;
        tot[k] = r.total_s;
    }
    r.serial_s = median(ser, cfg->repeats);
    r.parallel_s = median(par, cfg->repeats);
    r.total_s = median(tot, cfg->repeats);
    return r;
}

/*
 * Choose the length of the serial chain so that the serial phase takes
 * serial_pct % of the 1-thread run time:
 *      Ts / (Ts + Tp) = s   =>   Ts = Tp * s / (1 - s)
 */
static void calibrate(config_t *cfg, chunk_t *chunks)
{
    cfg->chain_iters = 0;
    run_t r = measure(cfg, 0, NULL, 1, chunks, cfg->chunks);
    double tp = r.parallel_s;

    const uint64_t probe = 20000000ULL;          /* time 20 M chain steps */
    double t0 = now_seconds();
    g_sink = serial_chain(probe, 7);
    double rate = probe / (now_seconds() - t0);  /* steps per second */

    double s = cfg->serial_pct / 100.0;
    if (s >= 0.99)
        s = 0.99;
    cfg->chain_iters = (s <= 0.0) ? 0 : (uint64_t)(rate * tp * s / (1.0 - s));
}

static void check(uint64_t got, uint64_t want, const char *who, int p)
{
    if (got != want) {
        fprintf(stderr, "ERROR: %s with %d threads counted %llu primes, "
                        "serial counted %llu\n",
                who, p, (unsigned long long)got, (unsigned long long)want);
        exit(2);
    }
}

/* ------------------------------------------------------------------------- */
/* Mode 1: speedup (core requirement)                                        */
/* ------------------------------------------------------------------------- */

static void mode_speedup(config_t *cfg)
{
    printf("\n=== SPEEDUP: thread pool vs OpenMP vs Amdahl's law ===\n");
    chunk_t *chunks = make_chunks(cfg->n, cfg->chunks);
    calibrate(cfg, chunks);

    run_t base = measure(cfg, 0, NULL, 1, chunks, cfg->chunks);
    double f = base.serial_s / base.total_s;   /* measured serial fraction */

    printf("primes below %llu = %llu   chunks = %llu   repeats = %d\n",
           (unsigned long long)cfg->n, (unsigned long long)base.primes,
           (unsigned long long)cfg->chunks, cfg->repeats);
    printf("serial baseline T(1) = %.3f s  (serial phase %.3f s + parallel "
           "phase %.3f s)\n", base.total_s, base.serial_s, base.parallel_s);
    printf("measured serial fraction f = %.3f  ->  Amdahl limit 1/f = %.2fx\n\n",
           f, f > 0 ? 1.0 / f : 0.0);

    FILE *csv = open_csv(cfg, "speedup.csv",
        "threads,pool_time,pool_speedup,omp_time,omp_speedup,amdahl_speedup,"
        "pool_efficiency,omp_efficiency,pool_karp_flatt,omp_karp_flatt,"
        "pool_create_ms");

    printf("%7s | %9s %8s %6s | %9s %8s %6s | %8s | %8s %8s\n", "threads",
           "pool(s)", "speedup", "eff", "omp(s)", "speedup", "eff",
           "Amdahl", "KF pool", "KF omp");
    printf("--------+---------------------------+---------------------------"
           "+----------+------------------\n");

    for (int p = 1; p <= cfg->max_threads; p++) {
        double tc0 = now_seconds();
        threadpool_t *pool = tp_create(p, 0);
        double create_ms = (now_seconds() - tc0) * 1000.0;
        if (!pool) {
            fprintf(stderr, "tp_create(%d) failed\n", p);
            exit(1);
        }
        run_pool(cfg, pool, chunks, cfg->chunks);         /* warm-up */
        run_t rp = measure(cfg, 1, pool, p, chunks, cfg->chunks);
        tp_destroy(pool, TP_GRACEFUL);

        run_omp(cfg, p, chunks, cfg->chunks);             /* warm-up */
        run_t ro = measure(cfg, 2, NULL, p, chunks, cfg->chunks);

        check(rp.primes, base.primes, "pool", p);
        check(ro.primes, base.primes, "OpenMP", p);

        double sp = base.total_s / rp.total_s;
        double so = base.total_s / ro.total_s;
        double sa = amdahl(f, p);
        printf("%7d | %9.3f %7.2fx %5.0f%% | %9.3f %7.2fx %5.0f%% | %7.2fx | "
               "%8.3f %8.3f\n", p, rp.total_s, sp, 100.0 * sp / p,
               ro.total_s, so, 100.0 * so / p, sa,
               karp_flatt(sp, p), karp_flatt(so, p));
        if (csv)
            fprintf(csv, "%d,%.6f,%.4f,%.6f,%.4f,%.4f,%.4f,%.4f,%.4f,%.4f,%.4f\n",
                    p, rp.total_s, sp, ro.total_s, so, sa, sp / p, so / p,
                    karp_flatt(sp, p), karp_flatt(so, p), create_ms);
    }
    if (csv)
        fclose(csv);
    printf("\nAll pool and OpenMP results matched the serial prime count.\n");
    printf("KF = Karp-Flatt experimentally determined serial fraction.\n");
    free(chunks);
}

/* ------------------------------------------------------------------------- */
/* Mode 2: serial-fraction sweep (extension)                                 */
/* ------------------------------------------------------------------------- */

static void mode_serial(config_t *cfg)
{
    static const double pcts[] = {0, 5, 10, 25, 50, 75};
    const int npcts = (int)(sizeof pcts / sizeof pcts[0]);
    int p = cfg->max_threads;
    double saved_pct = cfg->serial_pct;

    printf("\n=== SERIAL FRACTION SWEEP at %d threads ===\n", p);
    chunk_t *chunks = make_chunks(cfg->n, cfg->chunks);
    FILE *csv = open_csv(cfg, "serial_sweep.csv",
        "target_pct,measured_f,pool_speedup,omp_speedup,amdahl_speedup,"
        "amdahl_limit");

    printf("%8s %8s | %9s %9s | %9s %11s\n", "target", "f", "pool",
           "OpenMP", "Amdahl", "limit 1/f");
    printf("------------------+---------------------+----------------------\n");

    threadpool_t *pool = tp_create(p, 0);
    for (int i = 0; i < npcts; i++) {
        cfg->serial_pct = pcts[i];
        calibrate(cfg, chunks);
        run_t base = measure(cfg, 0, NULL, 1, chunks, cfg->chunks);
        double f = base.serial_s / base.total_s;
        run_pool(cfg, pool, chunks, cfg->chunks);
        run_t rp = measure(cfg, 1, pool, p, chunks, cfg->chunks);
        run_omp(cfg, p, chunks, cfg->chunks);
        run_t ro = measure(cfg, 2, NULL, p, chunks, cfg->chunks);
        check(rp.primes, base.primes, "pool", p);
        check(ro.primes, base.primes, "OpenMP", p);

        double sp = base.total_s / rp.total_s, so = base.total_s / ro.total_s;
        double sa = amdahl(f, p), lim = f > 0.001 ? 1.0 / f : 0.0;
        printf("%7.0f%% %8.3f | %8.2fx %8.2fx | %8.2fx ", pcts[i], f, sp, so,
               sa);
        if (lim > 0)
            printf("%10.2fx\n", lim);
        else
            printf("%11s\n", "none");
        if (csv)
            fprintf(csv, "%.0f,%.4f,%.4f,%.4f,%.4f,%.4f\n", pcts[i], f, sp, so,
                    sa, lim);
    }
    tp_destroy(pool, TP_GRACEFUL);
    if (csv)
        fclose(csv);
    cfg->serial_pct = saved_pct;
    free(chunks);
}

/* ------------------------------------------------------------------------- */
/* Mode 3: task granularity (extension)                                      */
/* ------------------------------------------------------------------------- */

static void mode_granularity(config_t *cfg)
{
    int p = cfg->max_threads;
    double saved_pct = cfg->serial_pct;
    cfg->serial_pct = 0;           /* look at the parallel part only */
    cfg->chain_iters = 0;

    printf("\n=== TASK GRANULARITY at %d threads (no serial phase) ===\n", p);
    uint64_t list[16];
    int nl = 0;
    const uint64_t mult[] = {0, 1, 4, 16, 64, 256, 1024, 8192, 65536};
    for (size_t i = 0; i < sizeof mult / sizeof mult[0]; i++) {
        uint64_t c = (mult[i] == 0) ? 1 : mult[i] * (uint64_t)p;
        if (c > cfg->n / 2)
            break;
        if (nl == 0 || c != list[nl - 1])
            list[nl++] = c;
    }

    FILE *csv = open_csv(cfg, "granularity.csv",
        "chunks,numbers_per_chunk,pool_time,pool_speedup,omp_time,omp_speedup");

    chunk_t *one = make_chunks(cfg->n, 1);
    run_t base = measure(cfg, 0, NULL, 1, one, 1);
    free(one);
    printf("serial time = %.3f s\n", base.total_s);
    printf("%9s %12s | %9s %8s | %9s %8s\n", "tasks", "nums/task",
           "pool(s)", "speedup", "omp(s)", "speedup");
    printf("-----------------------+--------------------+-------------------\n");

    threadpool_t *pool = tp_create(p, 0);
    for (int i = 0; i < nl; i++) {
        uint64_t c = list[i];
        chunk_t *chunks = make_chunks(cfg->n, c);
        config_t local = *cfg;
        local.chunks = c;
        run_pool(&local, pool, chunks, c);
        run_t rp = measure(&local, 1, pool, p, chunks, c);
        run_omp(&local, p, chunks, c);
        run_t ro = measure(&local, 2, NULL, p, chunks, c);
        check(rp.primes, base.primes, "pool", p);
        check(ro.primes, base.primes, "OpenMP", p);
        double sp = base.total_s / rp.total_s, so = base.total_s / ro.total_s;
        printf("%9llu %12llu | %9.3f %7.2fx | %9.3f %7.2fx\n",
               (unsigned long long)c, (unsigned long long)((cfg->n - 2) / c),
               rp.total_s, sp, ro.total_s, so);
        if (csv)
            fprintf(csv, "%llu,%llu,%.6f,%.4f,%.6f,%.4f\n",
                    (unsigned long long)c,
                    (unsigned long long)((cfg->n - 2) / c), rp.total_s, sp,
                    ro.total_s, so);
        free(chunks);
    }
    tp_destroy(pool, TP_GRACEFUL);
    if (csv)
        fclose(csv);
    cfg->serial_pct = saved_pct;
}

/* ------------------------------------------------------------------------- */
/* Mode 4: OpenMP scheduling policies (extension)                            */
/* ------------------------------------------------------------------------- */

/* Count primes in [2, n) one number per loop iteration, with whatever
 * schedule was set by omp_set_schedule() (schedule(runtime)). */
static double omp_numbers(uint64_t n, int threads, uint64_t *out)
{
    long long hi = (long long)n;
    uint64_t total = 0;
    omp_set_num_threads(threads);
    double t0 = now_seconds();
#pragma omp parallel for schedule(runtime) reduction(+ : total)
    for (long long x = 2; x < hi; x++)
        total += (uint64_t)is_prime((uint64_t)x);
    *out = total;
    return now_seconds() - t0;
}

static void mode_schedule(config_t *cfg)
{
    int p = cfg->max_threads;
    printf("\n=== OPENMP SCHEDULING at %d threads (no serial phase) ===\n", p);
    printf("Bigger numbers take longer to test, so equal-sized blocks of the\n"
           "loop are NOT equal work. This is where the schedule matters.\n");

    struct { const char *name; omp_sched_t kind; int chunk; } s[] = {
        {"static (one block/thread)", omp_sched_static, 0},
        {"static,1000",               omp_sched_static, 1000},
        {"dynamic,1",                 omp_sched_dynamic, 1},
        {"dynamic,1000",              omp_sched_dynamic, 1000},
        {"guided",                    omp_sched_guided, 0},
    };
    const int ns = (int)(sizeof s / sizeof s[0]);

    FILE *csv = open_csv(cfg, "schedule.csv", "schedule,time,speedup");

    uint64_t want = 0;
    double tser[MAX_REPEATS];
    for (int k = 0; k < cfg->repeats; k++)
        tser[k] = omp_numbers(cfg->n, 1, &want);
    double t1 = median(tser, cfg->repeats);
    printf("1 thread: %.3f s, %llu primes\n", t1, (unsigned long long)want);
    printf("%-28s %9s %9s\n", "schedule", "time(s)", "speedup");

    for (int i = 0; i < ns; i++) {
        double t[MAX_REPEATS];
        uint64_t got;
        omp_set_schedule(s[i].kind, s[i].chunk);
        for (int k = 0; k < cfg->repeats; k++) {
            t[k] = omp_numbers(cfg->n, p, &got);
            check(got, want, s[i].name, p);
        }
        double tm = median(t, cfg->repeats);
        printf("%-28s %9.3f %8.2fx\n", s[i].name, tm, t1 / tm);
        if (csv)
            /* names contain commas ("static,1000"), so quote them */
            fprintf(csv, "\"%s\",%.6f,%.4f\n", s[i].name, tm, t1 / tm);
    }

    /* The pool with one task per thread behaves like static scheduling;
     * with many small tasks it behaves like dynamic scheduling. */
    uint64_t counts[2] = {(uint64_t)p, (uint64_t)p * 64};
    const char *names[2] = {"pool, 1 task per thread", "pool, 64 tasks/thread"};
    threadpool_t *pool = tp_create(p, 0);
    config_t local = *cfg;
    local.chain_iters = 0;
    for (int i = 0; i < 2; i++) {
        local.chunks = counts[i];
        chunk_t *chunks = make_chunks(cfg->n, counts[i]);
        run_t r = measure(&local, 1, pool, p, chunks, counts[i]);
        check(r.primes, want, names[i], p);
        printf("%-28s %9.3f %8.2fx\n", names[i], r.total_s, t1 / r.total_s);
        if (csv)
            fprintf(csv, "\"%s\",%.6f,%.4f\n", names[i], r.total_s,
                    t1 / r.total_s);
        free(chunks);
    }

    /* Show how the work was spread over the workers for the last run. */
    tp_stats_t st;
    if (tp_get_stats(pool, &st) == 0) {
        printf("tasks run by each pool worker (all runs above):");
        for (int i = 0; i < st.num_threads; i++)
            printf(" %zu", st.per_worker[i]);
        printf("\n");
        free(st.per_worker);
    }
    tp_destroy(pool, TP_GRACEFUL);
    if (csv)
        fclose(csv);
}

/* ------------------------------------------------------------------------- */
/* main                                                                      */
/* ------------------------------------------------------------------------- */

static void usage(const char *prog)
{
    fprintf(stderr,
            "usage: %s [speedup|serial|granularity|schedule|all] "
            "[-n N] [-t threads] [-s serial%%] [-c chunks] [-r repeats] "
            "[-o dir]\n", prog);
    exit(1);
}

int main(int argc, char **argv)
{
    config_t cfg = {
        .n = 6000000ULL,
        .max_threads = omp_get_num_procs(),
        .serial_pct = 10.0,
        .chunks = 256,
        .repeats = 3,
        .out_dir = "results",
        .chain_iters = 0,
    };
    const char *mode = "speedup";
    setvbuf(stdout, NULL, _IOLBF, 0);   /* show each line at once, even through tee */
    int i = 1;
    if (argc > 1 && argv[1][0] != '-')
        mode = argv[i++];

    for (; i < argc; i++) {
        if (i + 1 >= argc)
            usage(argv[0]);
        const char *opt = argv[i], *val = argv[++i];
        if (!strcmp(opt, "-n"))
            cfg.n = strtoull(val, NULL, 10);
        else if (!strcmp(opt, "-t"))
            cfg.max_threads = atoi(val);
        else if (!strcmp(opt, "-s"))
            cfg.serial_pct = atof(val);
        else if (!strcmp(opt, "-c"))
            cfg.chunks = strtoull(val, NULL, 10);
        else if (!strcmp(opt, "-r"))
            cfg.repeats = atoi(val);
        else if (!strcmp(opt, "-o"))
            cfg.out_dir = val;
        else
            usage(argv[0]);
    }

    /* Validate input so bad arguments give a message, not a crash. */
    if (cfg.n < 3 || cfg.max_threads < 1 || cfg.max_threads > MAX_THREADS ||
        cfg.serial_pct < 0 || cfg.serial_pct >= 100 || cfg.chunks < 1 ||
        cfg.repeats < 1 || cfg.repeats > MAX_REPEATS) {
        fprintf(stderr, "invalid option value: need n >= 3, 1 <= threads <= %d,"
                        " 0 <= serial%% < 100, chunks >= 1, 1 <= repeats <= %d\n",
                MAX_THREADS, MAX_REPEATS);
        return 1;
    }

    printf("Thread Pools and OpenMP benchmark | CPUs available: %d | "
           "max threads: %d\n", omp_get_num_procs(), cfg.max_threads);

    int all = !strcmp(mode, "all");
    if (all || !strcmp(mode, "speedup"))
        mode_speedup(&cfg);
    if (all || !strcmp(mode, "serial"))
        mode_serial(&cfg);
    if (all || !strcmp(mode, "granularity"))
        mode_granularity(&cfg);
    if (all || !strcmp(mode, "schedule"))
        mode_schedule(&cfg);
    if (!all && strcmp(mode, "speedup") && strcmp(mode, "serial") &&
        strcmp(mode, "granularity") && strcmp(mode, "schedule"))
        usage(argv[0]);
    return 0;
}
