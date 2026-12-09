// Builds thread_pool_project_Report.docx for CS-330 Topic 01 (Thread Pools and OpenMP).
// usage: node build_report.js <results_dir> <diagram_dir> <out.docx>
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, WidthType, ShadingType, BorderStyle, LevelFormat,
  Footer, PageNumber, PageBreak, TableLayoutType, VerticalAlign,
} = require(process.env.NODE_MODULES_DIR ? path.join(process.env.NODE_MODULES_DIR, "docx") : "docx");

const [RES, DIAG, OUT] = process.argv.slice(2);

// ---------------------------------------------------------------- layout
const PAGE_W = 11906, PAGE_H = 16838, MARGIN = 1300;          // A4, ~2.3 cm
const CONTENT_W = PAGE_W - 2 * MARGIN;                          // DXA
const CONTENT_PX = Math.round(CONTENT_W / 1440 * 96);           // ~593 px
const FONT = "Calibri", MONO = "Consolas";
const BLUE = "1F5FAD", GRAY = "595959", LIGHT = "F2F4F7", HEAD_FILL = "DCE8F7";

// ---------------------------------------------------------------- helpers
function runs(text, base = {}) {
  // **bold**, `code` inline markup
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else out.push(new TextRun({ text: t.slice(1, -1), font: MONO, size: 20, ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}
const P = (text, opts = {}) => new Paragraph({
  children: runs(text), spacing: { after: 120, line: 276 },
  alignment: text.includes("`") ? AlignmentType.LEFT : AlignmentType.JUSTIFIED, ...opts,
});
const H1 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(text)] });
const H2 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(text)] });
const BUL = (text, level = 0) => new Paragraph({
  children: runs(text), numbering: { reference: "bullets", level }, spacing: { after: 60, line: 264 },
});
const NUM = (text, ref = "numbers") => new Paragraph({
  children: runs(text), numbering: { reference: ref, level: 0 }, spacing: { after: 60, line: 264 },
});
function CODE(lines) {
  return lines.map((l, i) => new Paragraph({
    children: [new TextRun({ text: l === "" ? " " : l, font: MONO, size: 17 })],
    shading: { type: ShadingType.CLEAR, color: "auto", fill: LIGHT },
    spacing: { before: i === 0 ? 60 : 0, after: i === lines.length - 1 ? 160 : 0, line: 240 },
    indent: { left: 200, right: 200 },
    keepLines: true, keepNext: i !== lines.length - 1,
  }));
}
function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), data: b };
}
let figNo = 0, tabNo = 0;
function FIG(file, caption, widthFrac = 0.92) {
  const s = pngSize(file);
  const w = Math.round(CONTENT_PX * widthFrac), h = Math.round(w * s.h / s.w);
  figNo++;
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
      children: [new ImageRun({ type: "png", data: s.data, transformation: { width: w, height: h },
        altText: { title: `Figure ${figNo}`, description: caption, name: `fig${figNo}` } })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 200 },
      children: [new TextRun({ text: `Figure ${figNo}. `, bold: true, size: 19, color: GRAY }),
                 new TextRun({ text: caption, italics: true, size: 19, color: GRAY })],
    }),
  ];
}
function CAPTION_T(caption) {
  tabNo++;
  return new Paragraph({
    keepNext: true, spacing: { before: 120, after: 80 },
    children: [new TextRun({ text: `Table ${tabNo}. `, bold: true, size: 19, color: GRAY }),
               new TextRun({ text: caption, italics: true, size: 19, color: GRAY })],
  });
}
const border = { style: BorderStyle.SINGLE, size: 4, color: "BFC7D2" };
const borders = { top: border, bottom: border, left: border, right: border };
function TABLE(header, rows, fracs, opts = {}) {
  const widths = fracs.map((f) => Math.floor(CONTENT_W * f));
  widths[widths.length - 1] = CONTENT_W - widths.slice(0, -1).reduce((a, b) => a + b, 0);
  const cell = (text, i, isHead, rowIdx) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA }, borders,
    verticalAlign: VerticalAlign.CENTER,
    shading: isHead ? { type: ShadingType.CLEAR, color: "auto", fill: HEAD_FILL }
                    : (opts.zebra && rowIdx % 2 === 1 ? { type: ShadingType.CLEAR, color: "auto", fill: "F7F9FC" } : undefined),
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    children: [new Paragraph({
      alignment: (opts.align && opts.align[i]) || AlignmentType.LEFT,
      children: runs(String(text), { size: opts.size || 19, bold: isHead || undefined }),
    })],
  });
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: widths,
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: header.map((h, i) => cell(h, i, true, 0)) }),
      ...rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false, ri)) })),
    ],
  });
}
const SPACER = () => new Paragraph({ spacing: { after: 80 }, children: [] });

// ---------------------------------------------------------------- data
function readCsv(f) {
  const lines = fs.readFileSync(f, "utf8").trim().split(/\r?\n/);
  const head = lines[0].split(",");
  return lines.slice(1).map((l) => {
    const cells = l.match(/("([^"]*)"|[^,]+)/g).map((c) => c.replace(/^"|"$/g, ""));
    const o = {}; head.forEach((h, i) => (o[h] = cells[i])); return o;
  });
}
const sp = readCsv(path.join(RES, "speedup.csv"));
const ser = readCsv(path.join(RES, "serial_sweep.csv"));
const gran = readCsv(path.join(RES, "granularity.csv"));
const sch = readCsv(path.join(RES, "schedule.csv"));
const over = readCsv(path.join(RES, "oversubscribe", "speedup.csv"));
const reps = [1, 2, 3].map((k) => readCsv(path.join(RES, `repeat${k}`, "speedup.csv")));
const f2 = (x) => Number(x).toFixed(2), f3 = (x) => Number(x).toFixed(3);
const x2 = (x) => `${f2(x)}x`;
const at4 = (rows) => rows.find((r) => r.threads === "4");
const p4 = [at4(sp), at4(over), ...reps.map(at4)];
const poolRange = [Math.min(...p4.map((r) => +r.pool_speedup)), Math.max(...p4.map((r) => +r.pool_speedup))];
const ompRange = [Math.min(...p4.map((r) => +r.omp_speedup)), Math.max(...p4.map((r) => +r.omp_speedup))];
const benchOut = fs.readFileSync(path.join(RES, "bench_output.txt"), "utf8");
const fMeasured = benchOut.match(/measured serial fraction f = ([0-9.]+)/)[1];
const T1 = benchOut.match(/serial baseline T\(1\) = ([0-9.]+) s\s+\(serial phase ([0-9.]+) s \+ parallel phase ([0-9.]+) s\)/);
const kfs = sp.filter((r) => r.threads !== "1").flatMap((r) => [+r.pool_karp_flatt, +r.omp_karp_flatt]);
const kfMin = f2(Math.min(...kfs)), kfMax = f2(Math.max(...kfs));
const demo = fs.readFileSync(path.join(RES, "demo_output.txt"), "utf8").trimEnd().split(/\r?\n/);

// ---------------------------------------------------------------- cover
const cover = [
  new Paragraph({ spacing: { before: 1400, after: 120 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "CS-330  OPERATING SYSTEMS", size: 26, color: GRAY, bold: true })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 900 },
    children: [new TextRun({ text: "Semester Project Report", size: 26, color: GRAY })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
    children: [new TextRun({ text: "Thread Pools and OpenMP", size: 56, bold: true, color: BLUE })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: BLUE, space: 8 } },
    children: [new TextRun({ text: "A POSIX thread pool and OpenMP compared with Amdahl's law", size: 26, italics: true, color: GRAY })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 300, after: 900 },
    children: [new TextRun({ text: "Topic 01   |   Group 7", size: 28, bold: true })] }),
  TABLE(["Member", "Registration number"], [
    ["Syed Ali Asghar", "508491"],
    ["Waniya Khan", "527292"],
  ], [0.55, 0.45], { size: 22 }),
  new Paragraph({ spacing: { before: 900, after: 60 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "Course Instructor: Dr. Sana Nasim", size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 },
    children: [new TextRun({ text: "Lab Engineer: Mr. Muhammad Ali", size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 },
    children: [new TextRun({ text: "BS Artificial Intelligence 2024", size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "December 2026", size: 22 })] }),
];

// ---------------------------------------------------------------- body
const body = [];
const add = (...xs) => xs.flat().forEach((x) => body.push(x));

// 1 Introduction
add(H1("1. Introduction"));
add(P("Many programs do a large number of independent pieces of work: a web server answers requests, a scientific program processes blocks of data. The simple way to use several cores is to create a new thread for every piece of work, but that is wasteful. Every `pthread_create()` asks the kernel for a new thread and stack, and every `pthread_join()` cleans it up. With small pieces of work, much of the time goes into creating and destroying threads; with thousands of pieces at once, the program may create thousands of threads and run out of memory, or spend its time switching between them."));
add(P("A **thread pool** solves both problems. A fixed number of worker threads is created once. Work is put into a shared queue, and every idle worker takes the next piece, runs it and comes back for more, so thread creation is paid once and the number of running threads never exceeds the pool size. **OpenMP** solves a similar problem from the compiler side: a `#pragma` marks a loop as parallel, and the runtime splits it between a team of threads that it keeps alive between parallel regions."));
add(P("Good thread management alone does not make a program p times faster on p cores. **Amdahl's law** shows that the part of a program that must run serially puts an upper limit on the speedup. In this project we:"));
add(NUM("built a thread pool in C with POSIX threads, one mutex and condition variables;", "intro"));
add(NUM("ran the same CPU-heavy job serially, with our pool and with OpenMP, on 1 to 4 threads;", "intro"));
add(NUM("compared the measured speedup with the speedup that Amdahl's law predicts; and", "intro"));
add(NUM("added extensions: a bounded queue with back-pressure, two shutdown modes, and experiments on the serial fraction, task size and OpenMP scheduling policies.", "intro"));

// 2 Background
add(H1("2. Background"));
add(H2("2.1 Thread pools"));
add(P("Operating System Concepts describes thread pools in Section 4.5.1 as a form of **implicit threading**: the programmer describes tasks, and a library decides which thread runs them. The textbook lists three benefits: an existing thread serves a task faster than a new one; the pool limits how many threads exist at once; and separating the task from the mechanism that runs it allows different strategies, such as delayed or periodic tasks. The pool size is usually set from the number of CPUs, the memory, or the expected load."));
add(P("Real systems use thread pools everywhere. Java offers `ExecutorService` and `Executors.newFixedThreadPool()`. Windows has a thread pool API (`CreateThreadpoolWork()` and `SubmitThreadpoolWork()`). The Linux kernel runs deferred work through **workqueues**, whose worker threads appear as `kworker` in the process list. Apple's Grand Central Dispatch (Section 4.5.4) keeps pools of threads behind its dispatch queues."));
add(H2("2.2 Mutexes and condition variables"));
add(P("The queue of a thread pool is shared by the thread that submits work and by all the workers, so it is a critical section and must be protected by a **mutex** (Section 6.5 and Section 7.3.1). A mutex alone is not enough: when the queue is empty a worker has nothing to do and should sleep without using the CPU, then wake up as soon as work arrives. This is what a **condition variable** provides (Section 7.3.3). `pthread_cond_wait()` releases the mutex and puts the thread to sleep in one atomic step; `pthread_cond_signal()` wakes one sleeping thread and `pthread_cond_broadcast()` wakes all of them. A woken thread must check its condition again in a `while` loop, because POSIX allows spurious wake-ups and because another thread may have taken the work first. A pool with a limited queue size is the classic **bounded-buffer** (producer-consumer) problem of Section 7.1.1: the submitter is the producer and the workers are the consumers."));
add(H2("2.3 OpenMP"));
add(P("OpenMP (Section 4.5.3) is a set of compiler directives and library functions for shared-memory parallel programming in C, C++ and Fortran. It follows the **fork-join** model: when the program reaches a parallel region, a team of threads is created (or reused) and runs the region, and at the end the threads wait for each other before the master thread continues. With `#pragma omp parallel for` the iterations of a loop are divided between the threads. The `reduction(+:sum)` clause gives every thread a private copy of `sum` and adds the copies at the end, and the `schedule` clause decides how iterations are handed out: `static` divides the loop into equal blocks in advance, `dynamic` hands out a new block whenever a thread becomes free, and `guided` starts with large blocks and makes them smaller as the loop runs. The GNU implementation, `libgomp`, keeps its team of threads alive between parallel regions, so OpenMP itself is built on a thread pool."));
add(H2("2.4 Amdahl's law"));
add(P("Suppose a fraction f of a program's run time on one core is serial and the rest, 1 − f, can be split perfectly between p cores. The serial part still takes the same time, and the parallel part takes 1/p of its old time. The best possible speedup is therefore (Section 4.2):"));
add(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 160 },
  children: [new TextRun({ text: "speedup(p)  ≤  1 / ( f + (1 − f) / p )", size: 26, bold: true, font: "Cambria Math" })] }));
add(P("As p grows, the second term goes to zero and the speedup can never exceed 1/f. With 10% serial code, no number of cores can make the program more than 10 times faster. Figure 1 shows this for f = 0.1. Amdahl's law assumes that the parallel part has no overhead at all. Real programs pay for thread start-up, locking and uneven load, so measured speedups are lower. The **Karp–Flatt metric** turns a measured speedup S back into the serial fraction that would explain it: e = (1/S − 1/p) / (1 − 1/p). If e is larger than the real serial fraction f, the difference is overhead."));
add(FIG(path.join(DIAG, "amdahl_model.png"), "Amdahl's law with a 10% serial part: the serial part (orange) does not shrink, so 4 cores give 3.08x, not 4x.", 0.75));

// 3 Design
add(H1("3. Design"));
add(H2("3.1 Overview"));
add(P("Figure 2 shows how the program works. The main thread first runs the serial phase of the job. It then cuts the prime-counting range into chunks and submits one task per chunk to the pool with `tp_submit()`. The tasks wait in a FIFO queue. Each worker takes the task at the head of the queue, runs it without holding the lock, writes its answer into its own slot of a results array, and goes back to the queue. The main thread calls `tp_wait()`, which sleeps until the queue is empty and no task is running, and then adds up the results."));
add(FIG(path.join(DIAG, "architecture.png"), "Design of the thread pool: tasks flow from the main thread through the FIFO queue to the workers.", 0.9));
add(H2("3.2 Data structures"));
add(CAPTION_T("Main data structures of the pool (src/threadpool.c)."));
add(TABLE(["Structure / field", "Type", "Purpose"], [
  ["`tp_task_t`", "struct", "One queue node: function pointer `fn`, argument `arg`, pointer `next`."],
  ["`head`, `tail`, `queue_len`", "pointers, size_t", "FIFO linked list: remove at head, add at tail, both O(1)."],
  ["`capacity`", "size_t", "0 = unbounded; otherwise the most tasks the queue may hold."],
  ["`threads[ ]`", "pthread_t array", "The worker threads, created once in `tp_create()`."],
  ["`lock`", "pthread_mutex_t", "Protects the queue and every counter below."],
  ["`not_empty`, `not_full`, `all_done`", "pthread_cond_t", "Condition variables (Table 2)."],
  ["`active`", "int", "Number of tasks running right now (needed by `tp_wait()`)."],
  ["`shutdown`, `mode`", "int, enum", "Set by `tp_destroy()`: graceful or immediate stop."],
], [0.33, 0.2, 0.47], { zebra: true }));
add(SPACER());
add(CAPTION_T("The three condition variables."));
add(TABLE(["Condition variable", "Who waits on it", "Waits while", "Who signals it"], [
  ["`not_empty`", "idle workers", "queue is empty and pool is not shutting down", "`tp_submit()` (signal one); `tp_destroy()` (broadcast)"],
  ["`not_full`", "`tp_submit()`", "bounded queue is full", "a worker that removed a task (signal one); `tp_destroy()`"],
  ["`all_done`", "`tp_wait()`", "queue not empty or a task is still running", "the worker that finishes the last task (broadcast)"],
], [0.18, 0.18, 0.32, 0.32], { zebra: true }));
add(H2("3.3 Algorithm of a worker thread"));
add(P("Every worker runs the loop below. The important design choices are that the task runs **outside** the lock, so the workers really run in parallel, and that every wait is inside a `while` loop."));
add(CODE([
  "lock(mutex)",
  "loop forever:",
  "    while queue is empty and not shutdown:",
  "        wait(not_empty, mutex)          // sleeps, releases the mutex",
  "    if shutdown and (queue is empty or mode == IMMEDIATE):",
  "        break",
  "    task = remove from head;  active = active + 1",
  "    if queue is bounded: signal(not_full)",
  "    unlock(mutex)",
  "    task.fn(task.arg)                    // the real work, no lock held",
  "    lock(mutex)",
  "    active = active - 1;  completed = completed + 1",
  "    if queue is empty and active == 0: broadcast(all_done)",
  "unlock(mutex)",
]));
add(P("`tp_submit()` allocates a task node before taking the lock (so the critical section stays short), waits on `not_full` if the queue is bounded and full, adds the node at the tail and signals `not_empty`. `tp_destroy()` sets `shutdown`; in immediate mode it also frees every queued task. It then broadcasts on all condition variables so that no thread stays asleep, and joins every worker."));
add(H2("3.4 The CPU-heavy job"));
add(P("The job has two phases, which matches the model behind Amdahl's law. The **serial phase** is a chain of pseudo-random number steps in which every step needs the result of the step before, so it cannot be split between threads. It stands for the parts of real programs that must run in order, such as reading input or writing output. Its length is calibrated so that it takes a chosen percentage of the one-thread run time (10% by default). The **parallel phase** counts the primes below N = 6,000,000 by trial division, so the correct answer, 412,849, is known in advance. The range is cut into 256 chunks. Testing a large number costs more than testing a small one, so equal-sized chunks are **not** equal work; this makes load balancing matter."));
add(P("Each chunk has its own result slot, so the workers never write to shared data and need no lock while counting. The slots are padded to 64 bytes, the size of a cache line, to avoid **false sharing**, where two cores slow each other down by writing to different variables in the same cache line."));
add(H2("3.5 Measurement method"));
add(BUL("T(1) is measured with plain serial code (no pool, no OpenMP), using wall-clock time from `clock_gettime(CLOCK_MONOTONIC)`. The serial fraction is f = (serial-phase time) / T(1)."));
add(BUL("For every thread count p the pool is created before timing starts, because a pool is created once and reused. One warm-up run is done, then three timed runs, and the **median** is kept."));
add(BUL("Measured speedup S(p) = T(1) / T(p); efficiency = S(p) / p; Amdahl's prediction = 1 / (f + (1 − f)/p)."));
add(BUL("Every pool and OpenMP result is compared with the serial prime count; the program stops if they ever differ."));

// 4 Implementation
add(H1("4. Implementation"));
add(H2("4.1 Environment"));
add(P("All results in this report were measured on **Kali GNU/Linux Rolling** (kernel 6.12) running in VMware Workstation with **4 virtual CPUs** and 4 GB of memory. The host is a laptop with an Intel Core i5-1334U, which has 2 performance cores and 8 efficiency cores (12 hardware threads). The code was compiled with **gcc 14.2** and GNU Make 4.4.1 using `-std=c11 -O2 -Wall -Wextra -pthread -fopenmp` and builds without any warning. No root access is needed. The code uses only POSIX and OpenMP, so it builds the same way on Ubuntu."));
add(H2("4.2 How to compile and run"));
add(CODE([
  "make                     # builds ./bench, ./tests and ./demo",
  "./tests                  # 30 correctness checks, exit status 0 if all pass",
  "./demo 3 10 4            # live demo: 3 workers, 10 tasks, queue capacity 4",
  "./bench [-n N -t P -s %serial -c chunks -r repeats]   # core experiment",
  "./bench serial           # extension: serial-fraction sweep",
  "./bench granularity      # extension: number of tasks",
  "./bench schedule         # extension: OpenMP scheduling policies",
  "make results             # tests + all experiments, saved in results/",
  "python3 scripts/plot_results.py    # graphs from the CSV files",
]));
add(H2("4.3 Key functions"));
add(CAPTION_T("Key functions and where they are."));
add(TABLE(["Function", "File", "What it does"], [
  ["`tp_create(n, capacity)`", "threadpool.c", "Allocates the pool, initialises the mutex and condition variables, starts n workers. Stops the started workers again if one fails to start."],
  ["`worker_main()`", "threadpool.c", "The worker loop of Section 3.3."],
  ["`tp_submit(pool, fn, arg)`", "threadpool.c", "Adds a task at the tail; blocks while a bounded queue is full; returns −1 during shutdown."],
  ["`tp_wait(pool)`", "threadpool.c", "Sleeps on `all_done` until the queue is empty and no task is running."],
  ["`tp_destroy(pool, mode)`", "threadpool.c", "Graceful (finish the queue) or immediate (drop queued tasks) shutdown; joins all workers."],
  ["`count_primes_range(lo, hi)`", "workload.c", "Trial division over [lo, hi)."],
  ["`serial_chain(iterations, seed)`", "workload.c", "The serial phase: dependent steps that cannot be parallelised."],
  ["`run_serial / run_pool / run_omp`", "bench.c", "Run the job three ways, timing the two phases; `calibrate()` sets the serial share."],
], [0.3, 0.15, 0.55], { zebra: true }));
add(H2("4.4 Problems we faced"));
add(BUL("**Sleeping workers.** Our first idea, checking the queue in a loop, would keep all workers busy-waiting and wasting CPU. Condition variables fixed this: idle workers use no CPU at all."));
add(BUL("**Waking up at the wrong time.** A woken worker may find that another worker already took the task, so every wait is inside a `while` loop that checks the condition again."));
add(BUL("**Knowing when all work is done.** An empty queue does not mean the work is finished, because tasks may still be running or submitting new tasks. The `active` counter fixed this: `tp_wait()` waits for an empty queue **and** `active == 0`. (A task must not call `tp_wait()`, since it would wait for itself.)"));
add(BUL("**Uneven chunks and noisy timings.** One chunk per thread left workers idle, so we use many more chunks than threads (Section 5.6). Because the VM shares the laptop with Windows, we added a warm-up run, kept the median of three runs and repeated the main experiment five times."));
add(BUL("**A bug in our CSV output.** Schedule names such as `static,1000` contain a comma, which broke the scheduling graph; text fields are now quoted."));
add(BUL("**Only 4 virtual CPUs.** We could measure at most 4-way parallelism, so we also ran 5 to 8 threads to show what happens with more threads than CPUs (Section 5.5)."));

// 5 Results
add(H1("5. Results and Analysis"));
add(H2("5.1 Correctness and edge-case tests"));
add(P("`./tests` runs 30 checks in 15 groups (Table 4). All 30 pass. Because thread bugs often appear only now and then, we ran the test program **25 times in a row** with no failure. We also built it with AddressSanitizer and UndefinedBehaviorSanitizer (no memory errors, leaks or undefined behaviour) and with ThreadSanitizer (**no data races** in the pool)."));
add(CAPTION_T("Test cases (src/tests.c). All passed."));
add(TABLE(["#", "Test", "What it shows"], [
  ["1", "`tp_create(0)`, `tp_create(-3)`, NULL function, NULL pool", "Invalid input is rejected, not crashed on"],
  ["2", "`tp_wait()` with nothing submitted", "Returns at once instead of hanging"],
  ["3", "100,000 tiny tasks on 8 workers", "Each task runs exactly once; statistics add up"],
  ["4", "1 worker, 50 tasks", "Tasks run in FIFO order"],
  ["5", "16 workers, 3 tasks", "More threads than work is handled"],
  ["6", "8 tasks of 50 ms on 4 workers", "4 tasks run at once; total ≈ 100 ms, not 400 ms"],
  ["7", "5 rounds of submit + wait", "The pool can be reused"],
  ["8", "Tasks that submit more tasks", "`tp_wait()` also waits for the child tasks"],
  ["9", "Bounded queue of capacity 2", "Queue never exceeds 2; the submitter blocks"],
  ["10", "Graceful destroy without `tp_wait()`", "Queued tasks still run"],
  ["11", "Immediate destroy", "Running task finishes, queued tasks are dropped"],
  ["12", "Submit during shutdown", "Refused with −1, no hang"],
  ["13", "Primes: [0,0), [0,2), [2,3), lo > hi, 91, 97, 1,000,001, 1,000,003, π(101) = 25, π(10⁶) = 78,498", "Workload is correct at the edges"],
  ["14", "7, 64 (more chunks than numbers), 1 and 256 chunks", "Chunks have no gaps or overlaps"],
  ["15", "Pool vs OpenMP vs serial, N = 500,000", "All three give 41,538"],
], [0.06, 0.52, 0.42], { zebra: true, size: 18 }));
add(H2("5.2 Live demo"));
add(P("The demo makes the pool visible. With 3 workers, 10 tasks and a queue capacity of 4, the main thread blocks when the queue is full and continues as soon as a worker takes a task. The 10 tasks together cover the numbers up to 10,000,001, and the total, 664,579, is the known number of primes below 10 million. An excerpt of the output from Kali:"));
add(CODE(demo.slice(2, 11).concat(["...", ...demo.slice(-3)])));
add(H2("5.3 Speedup: thread pool, OpenMP and Amdahl's law"));
add(P(`The serial baseline took T(1) = ${T1[1]} s: ${T1[2]} s in the serial phase and ${T1[3]} s in the parallel phase, so the measured serial fraction is **f = ${fMeasured}**. Amdahl's law therefore predicts at most ${x2(at4(sp).amdahl_speedup)} on 4 threads and never more than ${(1 / +fMeasured).toFixed(1)}x. Table 5 and Figure 3 show the results.`));
add(CAPTION_T("Speedup on 1-4 threads (N = 6,000,000, 256 chunks, 10% serial, median of 3)."));
add(TABLE(["Threads", "Pool time (s)", "Pool speedup", "OpenMP time (s)", "OpenMP speedup", "Amdahl", "Karp–Flatt pool / OpenMP"],
  sp.map((r) => [r.threads, f3(r.pool_time), x2(r.pool_speedup), f3(r.omp_time), x2(r.omp_speedup), x2(r.amdahl_speedup),
    r.threads === "1" ? "–" : `${f2(r.pool_karp_flatt)} / ${f2(r.omp_karp_flatt)}`]),
  [0.1, 0.14, 0.13, 0.15, 0.15, 0.12, 0.21],
  { zebra: true, align: Array(7).fill(AlignmentType.CENTER) }));
add(FIG(path.join(RES, "speedup.png"), "Measured speedup of the pool and OpenMP against Amdahl's prediction and ideal linear speedup.", 0.62));
add(P(`**What the results show.** Both versions get faster as threads are added, and both stay **below** Amdahl's curve, as expected, because Amdahl's law is an upper bound. On 4 threads the pool reached ${x2(at4(sp).pool_speedup)} and OpenMP ${x2(at4(sp).omp_speedup)}, which is ${Math.round(100 * at4(sp).pool_speedup / at4(sp).amdahl_speedup)}% and ${Math.round(100 * at4(sp).omp_speedup / at4(sp).amdahl_speedup)}% of the prediction. The Karp–Flatt values (${kfMin}–${kfMax}) are clearly larger than the real serial fraction (0.10), so part of the loss comes from overhead rather than from serial code: the four virtual CPUs share the laptop with Windows and VMware, they may be placed on the slower efficiency cores, and the last chunks of the range are the most expensive, so at the end some workers wait while one finishes.`));
add(P(`**Pool versus OpenMP.** In this run the pool was slightly faster, but we repeated the 4-thread measurement five times and the pool ranged from ${x2(poolRange[0])} to ${x2(poolRange[1])} while OpenMP ranged from ${x2(ompRange[0])} to ${x2(ompRange[1])}. The difference between them is smaller than the run-to-run variation, so the honest conclusion is that **our pool performs as well as OpenMP** on this job. This makes sense: both hand out one chunk at a time to whichever thread is free, and libgomp itself keeps a pool of threads. With 1 thread the pool took ${f3(sp[0].pool_time)} s against ${T1[1]} s for plain serial code, and creating the pool took less than half a millisecond, so the pool adds almost no overhead.`));
add(H2("5.4 Effect of the serial fraction"));
add(P("We changed the length of the serial phase from 0% to 75% of T(1) and measured the speedup on 4 threads (Figure 4, Table 6). The measured curves have the same shape as Amdahl's curve: every bit of extra serial code costs speedup, and with f = 0.5 even a perfect machine could never be more than 2x faster. The gap between measurement and prediction is largest when f = 0 (3.34x instead of 4x). That 16% loss is pure overhead, which Amdahl's law does not model. As f grows, more of the time is spent in serial code, which has no parallel overhead, so the measured points move onto the curve."));
add(CAPTION_T("Serial-fraction sweep on 4 threads."));
add(TABLE(["Target serial share", "Measured f", "Pool", "OpenMP", "Amdahl", "Limit 1/f"],
  ser.map((r) => [`${r.target_pct}%`, f3(r.measured_f), x2(r.pool_speedup), x2(r.omp_speedup), x2(r.amdahl_speedup),
    +r.amdahl_limit > 0 ? x2(r.amdahl_limit) : "none"]),
  [0.2, 0.16, 0.16, 0.16, 0.16, 0.16], { zebra: true, align: Array(6).fill(AlignmentType.CENTER) }));
add(FIG(path.join(RES, "serial_sweep.png"), "Speedup on 4 threads as the serial fraction grows, compared with Amdahl's law.", 0.56));
add(H2("5.5 More threads than CPUs"));
add(P(`We also ran the pool and OpenMP with 5 to 8 threads on the 4-CPU VM (Table 7). The speedup stays at about 2.5x: extra threads do not add CPUs, they only take turns on the same 4. Amdahl's p is the number of **processors**, not threads, so the prediction for 8 "processors" (${x2(over[7].amdahl_speedup)}) does not apply here. This is also why the size of a thread pool is usually set from the number of CPUs.`));
add(CAPTION_T("Oversubscription: 1-8 threads on 4 virtual CPUs."));
add(TABLE(["Threads", "1", "2", "3", "4", "5", "6", "7", "8"], [
  ["Pool", ...over.map((r) => x2(r.pool_speedup))],
  ["OpenMP", ...over.map((r) => x2(r.omp_speedup))],
], [0.16, ...Array(8).fill(0.105)], { align: Array(9).fill(AlignmentType.CENTER) }));
add(H2("5.6 Task size (granularity)"));
add(P("With 4 threads and no serial phase, we changed how many tasks the range is cut into (Figure 5). With **1 task** one worker does everything (0.98x). With **4 tasks**, one per thread, each worker gets a chunk, but the chunk with the largest numbers takes the longest and the other workers sit idle at the end (2.32x). Between about **64 and 32,768 tasks** the work is well balanced and the speedup is about 3.0-3.2x. With **262,144 tasks** of only 22 numbers each, every task does so little work that the cost of `malloc()`, locking the queue and signalling becomes noticeable, and all four workers compete for the same mutex: the speedup falls to 2.79x. The right task size is between these extremes."));
add(FIG(path.join(RES, "granularity.png"), "Speedup on 4 threads for different numbers of tasks (log scale).", 0.6));
add(H2("5.7 OpenMP scheduling policies"));
add(P("Here OpenMP loops over the numbers directly, one number per iteration, with different `schedule` clauses (Figure 6). Plain `static` gives each thread one large block; the last block holds the largest numbers, so it is the slowest (2.32x). `static,1000` deals out blocks of 1,000 in turn, which spreads the expensive numbers between threads (3.15x). `dynamic,1` balances perfectly but takes a shared counter for each of the 6 million iterations, which costs time (2.90x). `dynamic,1000` combines good balance with low overhead and was the fastest (3.52x); `guided` was close (3.22x). Our pool shows the same pattern: 1 task per thread gave 2.89x and 64 tasks per thread gave 3.41x."));
add(FIG(path.join(RES, "schedule.png"), "OpenMP schedule clauses and our pool on the same uneven loop, 4 threads.", 0.6));
add(P("The \"1 task per thread\" case gave 2.32x in Section 5.6 and 2.89x here, although it is the same configuration. With only four big tasks, the result depends on which virtual CPU gets the most expensive chunk, so coarse division of work is not only slower but also less predictable."));

// 6 Limitations and conclusion
add(H1("6. Limitations and Conclusion"));
add(H2("6.1 Limitations"));
add(BUL("**One lock for the whole queue.** It is simple and was not a bottleneck for normal task sizes, but with very small tasks (Section 5.6) or many more cores, all workers would compete for it. Real pools such as Java's ForkJoinPool and Intel TBB give each worker its own queue and let idle workers **steal** work from others."));
add(BUL("**Measured in a 4-CPU virtual machine** on a laptop with mixed fast and slow cores. The absolute numbers are noisy and limited to 4-way parallelism. The same experiments on a lab machine with 8-16 physical cores would show the Amdahl limit more clearly."));
add(BUL("**Fixed pool size and no return values.** Our pool does not grow or shrink with the load, and a task cannot return a value directly (no \"futures\"); `tp_wait()` waits for all tasks rather than for one."));
add(BUL("**Synthetic serial phase.** The serial chain imitates serial code; in a real application the serial part would come from I/O and set-up work."));
add(H2("6.2 Conclusion"));
add(P("We built a working thread pool in C with POSIX threads, one mutex and three condition variables, and showed with 30 tests, repeated runs and sanitizers that it is correct, including edge cases such as empty waits, bounded queues, nested submissions and both shutdown modes. Running a CPU-heavy job with the pool and with OpenMP gave the same performance within measurement noise: about 2.5x on 4 virtual CPUs with a 10% serial part, against 3.06x predicted by Amdahl's law. Amdahl's law correctly predicted the shape of the speedup curve and the effect of more serial code, but it is an upper bound: overhead, uneven work and the virtual machine took away a further 15-20%. Our extensions showed that **how** work is divided matters as much as how many threads are used: too few tasks leave cores idle, too many tasks make the lock the bottleneck, and dynamic scheduling with medium-sized chunks worked best. With more time we would add work stealing, futures and an adaptive pool size, and repeat the measurements on a machine with more cores."));

// 7 References
add(H1("7. References"));
const refs = [
  "A. Silberschatz, P. B. Galvin and G. Gagne, Operating System Concepts, 10th ed. Hoboken, NJ: Wiley, 2018. Section 4.2 (Multicore Programming and Amdahl's Law), Section 4.5.1 (Thread Pools), Section 4.5.3 (OpenMP), Section 4.5.4 (Grand Central Dispatch), Section 6.5 (Mutex Locks), Section 7.1.1 (The Bounded-Buffer Problem), Section 7.3 (POSIX Synchronization).",
  "The Linux man-pages project: pthread_create(3), pthread_join(3), pthread_mutex_lock(3p), pthread_cond_wait(3p), pthread_cond_signal(3p), clock_gettime(2).",
  "OpenMP Architecture Review Board, OpenMP Application Programming Interface, Version 4.5, November 2015.",
  "Free Software Foundation, GNU libgomp: GNU Offloading and Multi Processing Runtime Library manual.",
  "G. M. Amdahl, \"Validity of the single processor approach to achieving large scale computing capabilities,\" in Proc. AFIPS Spring Joint Computer Conference, 1967, pp. 483-485.",
  "A. H. Karp and H. P. Flatt, \"Measuring parallel processor performance,\" Communications of the ACM, vol. 33, no. 5, pp. 539-543, 1990.",
  "Oracle, Java Platform SE documentation: java.util.concurrent.ExecutorService and Executors.",
  "Microsoft, \"Thread Pools,\" Win32 API documentation, Microsoft Learn.",
  "The Linux kernel documentation, \"Concurrency Managed Workqueue (cmwq),\" Documentation/core-api/workqueue.rst.",
];
refs.forEach((r) => add(NUM(r, "refs")));

// ---------------------------------------------------------------- document
const numberingLevel = (fmt, text) => [{ level: 0, format: fmt, text, alignment: AlignmentType.LEFT,
  style: { paragraph: { indent: { left: 500, hanging: 300 } } } }];
const doc = new Document({
  creator: "Group 7", title: "Thread Pools and OpenMP - Topic 01 Report",
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 30, bold: true, color: BLUE },
        paragraph: { spacing: { before: 320, after: 140 }, keepNext: true, keepLines: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 24, bold: true, color: "262626" },
        paragraph: { spacing: { before: 220, after: 100 }, keepNext: true, keepLines: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [
    { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 500, hanging: 280 } } } }] },
    { reference: "numbers", levels: numberingLevel(LevelFormat.DECIMAL, "%1.") },
    { reference: "intro", levels: numberingLevel(LevelFormat.DECIMAL, "%1.") },
    { reference: "refs", levels: numberingLevel(LevelFormat.DECIMAL, "[%1]") },
  ] },
  sections: [
    { properties: { page: { size: { width: PAGE_W, height: PAGE_H }, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } } },
      children: cover },
    { properties: { page: { size: { width: PAGE_W, height: PAGE_H }, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
        pageNumbers: { start: 1 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
        new TextRun({ text: "Topic 01 - Thread Pools and OpenMP    |    Page ", size: 18, color: GRAY }),
        new TextRun({ children: [PageNumber.CURRENT], size: 18, color: GRAY }),
      ] })] }) },
      children: body },
  ],
});
Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(OUT, buf); console.log("wrote", OUT); });
