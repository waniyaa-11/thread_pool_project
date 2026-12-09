# Study guide: Thread Pools and OpenMP

CS-330 Operating Systems, Topic 01, Group 7: Syed Ali Asghar (508491) and Waniya Khan (527292).

## 1. Project summary (memorize)

- **Core requirement:** build a **thread pool** (task queue, worker threads,
  condition variables), run a **CPU-heavy job** with the pool **and** with
  **OpenMP**, and compare the measured speedup with **Amdahl's law**:
  **S = 1 / (f + (1 − f)/p)**.
- **Our job:** a serial part (a chain of dependent steps, about 10% of the
  time) and a parallel part (count the primes below 6,000,000 = 412,849,
  cut into 256 chunks).
- **Result on 4 CPUs (Kali in VMware):** pool **2.62×**, OpenMP **2.41×**,
  Amdahl **3.06×** (f = 0.103). Over 5 runs pool and OpenMP overlap
  (2.49–2.62× vs 2.41–2.76×), so they perform the same.
- **Tests:** 30 checks, all pass; 25 runs in a row; AddressSanitizer,
  UndefinedBehaviorSanitizer and ThreadSanitizer clean.
- **Extensions:** bounded queue, graceful/immediate shutdown, serial-fraction
  sweep, task size, OpenMP scheduling, Karp–Flatt metric.
- **Textbook (OSC 10th ed.):** §4.2 Amdahl, §4.5.1 thread pools, §4.5.3 OpenMP,
  §7.3 POSIX mutex/condition variables, §7.1.1 bounded buffer.

## 2. Viva questions with short answers

**Why do thread pools exist?** Creating a thread per task is slow (kernel
call, new stack) and unbounded. A pool creates N threads once, reuses them,
and never runs more than N.

**Mutex vs condition variable?** A mutex lets one thread at a time touch the
queue. A condition variable lets a thread sleep until something changes,
using no CPU. `pthread_cond_wait()` releases the mutex and sleeps in one
step, and re-locks when it wakes.

**Why `while`, not `if`, around the wait?** Spurious wake-ups are allowed,
and another worker may have taken the task first. Re-check after waking.

**Why run the task outside the lock?** Otherwise only one worker could work
at a time.

**The three condition variables?**

| Variable | Who sleeps | Woken by |
|---|---|---|
| `not_empty` | idle workers | `tp_submit()` |
| `not_full` | `tp_submit()` when a bounded queue is full | a worker taking a task |
| `all_done` | `tp_wait()` | the worker finishing the last task |

**`tp_wait()`?** Sleeps until the queue is empty **and** `active == 0`.
A task must never call it (it would wait for itself: deadlock).

**Graceful vs immediate shutdown?** Graceful finishes the queue first;
immediate drops queued tasks. Both broadcast and join all workers.

**OpenMP?** `#pragma omp parallel for` splits a loop between threads;
`reduction(+:total)` gives each thread a private total and adds them;
`schedule`: static (equal blocks in advance), dynamic (next block to the free
thread), guided (big blocks first, then smaller). Fork–join model; `libgomp`
keeps its threads, so it is a thread pool too.

**Amdahl's law?** S ≤ 1/(f + (1−f)/p); never more than 1/f. f = 0.1, p = 4 → 3.08×.

**Karp–Flatt?** e = (1/S − 1/p)/(1 − 1/p) from the measured S. Ours was
0.18–0.31 > f = 0.10, so the extra loss is overhead.

**Why below Amdahl?** Locking/signalling overhead, uneven chunks (big numbers
cost more), the VM sharing the laptop, and slow efficiency cores on the
hybrid i5-1334U.

**More threads than CPUs?** 5–8 threads on 4 CPUs stay at ~2.5×; threads only
take turns. That is why pool size follows the CPU count.

**Task size?** 1 task: no speedup; 4 tasks: uneven (2.32×); 64–32k tasks:
balanced (~3.0–3.2×); 262k tiny tasks: overhead wins (2.79×).

**False sharing?** Cores writing different variables in one cache line slow
each other; result slots are padded to 64 bytes.

## 3. Code tour

| File | Lines | What to know |
|---|---|---|
| `src/threadpool.h` | 75 | API: `tp_create`, `tp_submit`, `tp_wait`, `tp_destroy`, `tp_get_stats` |
| `src/threadpool.c` | 319 | The pool. One mutex, three condition variables, linked-list queue, `active`, `shutdown` |
| `src/workload.c` | 64 | `is_prime`, `count_primes_range`, `serial_chain`, `chunk_bounds` |
| `src/timer.h` | 23 | `now_seconds()` with `CLOCK_MONOTONIC` |
| `src/bench.c` | 641 | `run_serial` / `run_pool` / `run_omp`, `calibrate`, median of 3; modes speedup, serial, granularity, schedule, all |
| `src/tests.c` | 368 | 30 checks in 15 groups |
| `src/demo.c` | 128 | Visible demo: who runs which task, queue full, total |
| `Makefile` | | `make`, `make test`, `make results`, `make clean`; `-std=c11 -O2 -Wall -Wextra -pthread -fopenmp` |

**Worker loop (`worker_main`) step by step:** lock → *while* queue empty and
not shutdown: wait on `not_empty` → if shutting down and nothing left: break →
take task from head, `active++` → signal `not_full` → **unlock, run task** →
lock, `active--`, `completed++` → if queue empty and `active == 0`:
broadcast `all_done`.

**Bench table columns:** threads | pool time, speedup, efficiency | OpenMP
time, speedup, efficiency | Amdahl | Karp–Flatt pool / OpenMP.

**Reading order:** `threadpool.h` → `threadpool.c` → `workload.c` → `demo.c`
→ `bench.c` → `tests.c`.

## 4. Who explains what

| Part | Slides | Speaker | Know deeply |
|---|---|---|---|
| Intro, problem, pools, OpenMP, Amdahl | 1–5 | Syed Ali Asghar | `workload.c`, `bench.c` |
| Design, worker loop, testing | 6–7, 9 | Waniya Khan | `threadpool.h/.c`, `tests.c` |
| Live demo | 8 | Both | `demo.c`, the commands |
| Results and extensions | 10–11 | Waniya Khan | speedup table, granularity, scheduling |
| Limitations, questions | 12 | Syed Ali Asghar | limitations, improvements |

Both of you should be able to explain the worker loop and Amdahl's law.
