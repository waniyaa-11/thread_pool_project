# Thread Pool Project — Thread Pools and OpenMP

CS-330 Operating Systems, Semester Project (Topic 01)
Group 7: Syed Ali Asghar, Waniya Khan

A thread pool written in C with POSIX threads, compared with OpenMP on the
same CPU-heavy job, and the measured speedup checked against Amdahl's law.

![Speedup of the thread pool and OpenMP against Amdahl's law](results/speedup.png)

On 4 CPUs (Kali Linux in VMware): thread pool **2.62×**, OpenMP **2.41×**,
Amdahl's law predicts **3.06×** for the measured 10.3 % serial fraction.

**Quick start**

```bash
make            # build ./tests, ./demo and ./bench
./tests         # 30 correctness checks
./demo 3 10 4   # watch 3 workers run 10 tasks through a queue of 4
./bench -r 1    # speedup table: pool vs OpenMP vs Amdahl
```

**Report and slides**

| | |
|---|---|
| Report (PDF) | [docs/report/thread_pool_project_Report.pdf](docs/report/thread_pool_project_Report.pdf) |
| Report (LaTeX source, Overleaf) | [docs/report/main.tex](docs/report/main.tex) |
| Report (Word) | [docs/report/thread_pool_project_Report.docx](docs/report/thread_pool_project_Report.docx) |
| Slides | [docs/slides/thread_pool_project_Slides.pptx](docs/slides/thread_pool_project_Slides.pptx) |
| Code zip (as submitted) | [docs/submission/thread_pool_project_Code.zip](docs/submission/thread_pool_project_Code.zip) |
| How to open, run and present | [docs/guides/HOW_TO_RUN.md](docs/guides/HOW_TO_RUN.md) |
| Study guide (viva questions, code tour) | [docs/guides/STUDY_GUIDE.md](docs/guides/STUDY_GUIDE.md) |
| Diagrams | [docs/figures/](docs/figures/) |
| Scripts that generated the slides, report and diagrams | [tools/](tools/README.md) |

## What this program does

**Core requirement**
1. A **thread pool** written with POSIX threads (`src/threadpool.c`): a FIFO
   task queue, a fixed set of worker threads, one mutex and condition
   variables, so idle workers sleep instead of spinning.
2. A **CPU-heavy job** (`src/workload.c`): a serial phase (a chain of steps
   where each one depends on the one before) followed by a parallel phase
   (counting the primes below N by trial division, cut into chunks).
3. The same job run **serially, with our pool and with OpenMP**, for 1…P
   threads. The measured speedup is printed next to the speedup **Amdahl's
   law** predicts from the measured serial fraction (`./bench speedup`).

**Extensions**
- Bounded queue with back-pressure: a second condition variable, `not_full`,
  makes `tp_submit()` block while the queue is full.
- Graceful and immediate shutdown, plus per-worker statistics.
- Serial-fraction sweep: measured speedup against Amdahl's curve for serial
  shares from 0 to 75 % (`./bench serial`).
- Karp–Flatt metric: the serial fraction worked back from the measured
  speedup, which shows how much of the loss is overhead.
- Task-granularity experiment: what happens with too few or too many tasks
  (`./bench granularity`).
- OpenMP `static`, `dynamic` and `guided` scheduling compared on an unevenly
  loaded loop (`./bench schedule`).

## Files

| File | Purpose |
|---|---|
| `src/threadpool.h`, `src/threadpool.c` | Thread pool: queue, workers, condition variables, wait, shutdown, statistics |
| `src/workload.h`, `src/workload.c` | Prime counting, serial chain, splitting the range into chunks |
| `src/timer.h` | Wall-clock timer (`clock_gettime(CLOCK_MONOTONIC)`) |
| `src/bench.c` | Benchmarks: pool vs OpenMP vs Amdahl, plus the extension experiments |
| `src/tests.c` | 30 correctness and edge-case checks |
| `src/demo.c` | Small visible run for the live demo |
| `Makefile` | Build rules |
| `scripts/plot_results.py` | Optional: draws the graphs (PNG) from the CSV files |
| `results/` | CSV files, graphs and saved output from our runs |
| `docs/report/` | Report: PDF, Word, and LaTeX source (single file, compiles on Overleaf) |
| `docs/slides/` | Presentation slides (PowerPoint) |
| `docs/guides/` | How-to-run guide and study guide |
| `docs/figures/` | Design and Amdahl diagrams used in the report and slides |
| `docs/submission/` | The code zip exactly as submitted |
| `tools/` | Scripts that generated the slides, Word report and diagrams |

## Requirements

- Linux (written for Ubuntu; also run on Kali Linux in VMware Workstation)
- `gcc` with OpenMP support (`libgomp`, part of the normal gcc package) and
  `make`. On Ubuntu: `sudo apt install build-essential`.
- No root access is needed to build or run.

## Build

```bash
make            # builds ./bench, ./tests and ./demo
make clean      # removes them
```

Without make:
```bash
gcc -std=c11 -O2 -Wall -Wextra -pthread -fopenmp -o bench src/bench.c src/threadpool.c src/workload.c
gcc -std=c11 -O2 -Wall -Wextra -pthread -fopenmp -o tests src/tests.c src/threadpool.c src/workload.c
gcc -std=c11 -O2 -Wall -Wextra -pthread -fopenmp -o demo  src/demo.c  src/threadpool.c src/workload.c
```

## Run

```bash
./tests                       # all correctness tests; exit status 0 = all pass
./demo                        # live demo: 3 workers, 10 tasks, queue capacity 4
./demo 2 8 2                  # 2 workers, 8 tasks, capacity 2 (main thread blocks)
./bench                       # core: speedup table, pool vs OpenMP vs Amdahl
./bench serial                # extension: serial-fraction sweep
./bench granularity           # extension: number of tasks
./bench schedule              # extension: OpenMP scheduling policies
./bench all                   # everything
make results                  # tests + all benchmarks, output saved in results/
python3 scripts/plot_results.py   # optional: graphs from results/*.csv (needs matplotlib)
```

`bench` options:

| Option | Meaning | Default |
|---|---|---|
| `-n N` | count primes below N | 6000000 |
| `-t P` | largest number of threads to try | number of CPUs |
| `-s S` | serial part, as % of the 1-thread run time | 10 |
| `-c C` | number of chunks (tasks) | 256 |
| `-r R` | repeats per measurement (median kept) | 3 |
| `-o DIR` | folder for CSV files | `results` |

Example: `./bench speedup -t 8 -s 20 -r 5`

## How the speedup is compared with Amdahl's law

1. A plain serial run gives `T(1)`, split into serial-phase time `Ts` and
   parallel-phase time `Tp`. The serial fraction is `f = Ts / (Ts + Tp)`.
2. For p threads, Amdahl's law predicts `S(p) = 1 / (f + (1 − f) / p)`.
3. The measured speedup is `S(p) = T(1) / T(p)` for the pool and for OpenMP.
   Efficiency is `S(p) / p`.
4. The Karp–Flatt metric `e = (1/S − 1/p) / (1 − 1/p)` is the serial fraction
   that would explain the measured speedup. If `e` is larger than `f`, the
   difference is overhead: thread start-up, locking, uneven load, and other
   programs sharing the CPUs.

Every pool and OpenMP run is checked against the serial prime count. If
they ever disagree, the program stops with an error.

## Test inputs

`./tests` covers:

| # | Test | Why |
|---|---|---|
| 1 | `tp_create(0)`, `tp_create(-3)`, NULL function, NULL pool | invalid input is rejected, not crashed on |
| 2 | `tp_wait()` with nothing submitted | must return at once, not hang |
| 3 | 100000 tiny tasks on 8 workers | each runs exactly once; statistics add up |
| 4 | 1 worker, 50 tasks | FIFO order is kept |
| 5 | 16 workers, 3 tasks | more threads than work |
| 6 | 8 × 50 ms tasks on 4 workers | tasks really run in parallel (about 100 ms, not 400 ms) |
| 7 | 5 rounds of submit + wait | the pool can be reused |
| 8 | tasks that submit tasks | `tp_wait()` also waits for the child tasks |
| 9 | bounded queue, capacity 2 | the queue never exceeds 2 and the submitter blocks |
| 10 | destroy without wait (graceful) | queued tasks still run |
| 11 | immediate destroy | queued tasks are dropped |
| 12 | submit during shutdown | refused with −1 |
| 13 | primes: ranges [0,0), [0,2), [2,3), lo > hi, 1, 91, 97, 1000001, 1000003, 25 below 101, 78498 below 10^6 | workload correctness and edge cases |
| 14 | 7, 64 (more chunks than numbers), 1, 256 chunks | chunks have no gaps or overlaps |
| 15 | pool vs OpenMP vs serial, N = 500000 | all give 41538 |

Benchmark inputs: N = 6,000,000 (412,849 primes), 256 chunks, 10 % serial
part, 3 repeats, 1 to P threads.

## Sample output

See `results/tests_output.txt` and `results/bench_output.txt` for complete
runs. CSV files for the graphs are in `results/`.

Measured on Kali GNU/Linux (kernel 6.12) in VMware Workstation with 4 virtual CPUs,
gcc 14.2. Your numbers will differ on other machines.

`./tests` (last lines):

```
[15] Pool, OpenMP and serial code agree
        serial = 41538, pool = 41538, OpenMP = 41538
  PASS  all three give 41538 primes below 500000

30 checks, 30 passed, 0 failed
```

`./bench speedup`:

```
primes below 6000000 = 412849   chunks = 256   repeats = 3
serial baseline T(1) = 1.105 s  (serial phase 0.113 s + parallel phase 0.998 s)
measured serial fraction f = 0.103  ->  Amdahl limit 1/f = 9.74x

threads |   pool(s)  speedup    eff |    omp(s)  speedup    eff |   Amdahl |  KF pool   KF omp
--------+---------------------------+---------------------------+----------+------------------
      1 |     1.087    1.02x   102% |     1.105    1.00x   100% |    1.00x |    0.000    0.000
      2 |     0.722    1.53x    76% |     0.676    1.63x    82% |    1.81x |    0.307    0.224
      3 |     0.545    2.03x    68% |     0.572    1.93x    64% |    2.49x |    0.240    0.277
      4 |     0.422    2.62x    66% |     0.458    2.41x    60% |    3.06x |    0.176    0.219
```

`./demo 3 10 4` (first and last lines):

```
Thread pool demo: 3 workers, 10 tasks, queue capacity 4

[ 0.000 s] main submitted task  1
[ 0.000 s] main submitted task  2
[ 0.000 s] main submitted task  3
[ 0.000 s] main submitted task  4
[ 0.000 s] main submitted task  5
[ 0.000 s]   W1  starts task  1  (numbers 2..1000001)
...
All done in 1.104 s. Total primes = 664579
Tasks run by each worker:  W1=3  W2=4  W3=3
Longest the queue ever got: 4 (capacity 4)
```

Other saved runs in `results/`: `oversubscribe/` (1-8 threads on 4 CPUs) and
`repeat1..3/` (the speedup run repeated, to show run-to-run variation).

## Who wrote which part

| Part | Member |
|---|---|
| Thread pool (`threadpool.c/.h`) and tests (`tests.c`) | Waniya Khan |
| Workload, OpenMP version and benchmarks (`workload.c`, `bench.c`, `scripts/plot_results.py`) | Syed Ali Asghar |
| Demo (`demo.c`), Makefile, README | Both |

Both members reviewed and can explain every file.

## Limitations

- One mutex guards the whole queue. With very small tasks it becomes the
  bottleneck (see `./bench granularity`). Per-worker queues with work
  stealing would remove it.
- `tp_wait()` must not be called from inside a task, because that task would
  wait for itself.
- Timings depend on the machine. Inside a VM the virtual CPUs share physical
  cores with the host, so expect more variation than on bare metal.

## References

- A. Silberschatz, P. B. Galvin, G. Gagne, *Operating System Concepts*, 10th
  ed., Wiley, 2018: Section 4.2 (Multicore Programming, Amdahl's law),
  Section 4.5.1 (Thread Pools), Section 4.5.3 (OpenMP), Section 7.3 (POSIX
  mutex locks and condition variables).
- Linux man pages: `pthread_create(3)`, `pthread_cond_wait(3p)`,
  `pthread_mutex_lock(3p)`, `clock_gettime(2)`.
- OpenMP Architecture Review Board, *OpenMP Application Programming
  Interface*, version 4.5: `parallel for`, `reduction`, `schedule`.
- G. M. Amdahl, "Validity of the single processor approach to achieving
  large scale computing capabilities", AFIPS Conference Proceedings, 1967.
- A. H. Karp and H. P. Flatt, "Measuring parallel processor performance",
  Communications of the ACM, 33(5), 1990.
