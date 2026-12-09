// Builds thread_pool_project_Slides.pptx (CS-330 Topic 01: Thread Pools and OpenMP).
// usage: node build_slides.js <results_dir> <diagram_dir> <out.pptx> [apply_theme.js]
// The optional 4th argument is a helper that writes the theme colours into the
// finished deck; without it the deck is still built, with Office default theme colours.
const fs = require("fs");
const path = require("path");
const pptxgen = require(process.env.NODE_MODULES_DIR ? path.join(process.env.NODE_MODULES_DIR, "pptxgenjs") : "pptxgenjs");
const [RES, DIAG, OUT, APPLY_THEME] = process.argv.slice(2);
const applyTheme = APPLY_THEME ? require(APPLY_THEME).applyTheme : null;

// ------------------------------------------------------------------ theme
const THEME = {
  name: "Thread Pool Queue",
  headFontFace: "Arial",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1A1F2B", lt1: "FFFFFF", dk2: "16233A", lt2: "EEF3FA",
    accent1: "257DE0", accent2: "F47230", accent3: "00A888", accent4: "F2A600",
    accent5: "6A4CE2", accent6: "6B7280", hlink: "257DE0", folHlink: "6A4CE2",
  },
};
const HEX = THEME.colors;
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";                       // 13.333 x 7.5 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Thread Pools and OpenMP";
pres.author = "Group 7";
const C = pres.SchemeColor;
const W = 13.333, M = 0.6, CW = W - 2 * M;
const MONO = "Consolas";
const SOFT = "9FB3CF";                              // muted text on dark slides

// ------------------------------------------------------------------ layouts
const footer = (dark) => ({ text: { text: "Topic 01  ·  Thread Pools and OpenMP  ·  Group 7",
  options: { x: M, y: 7.0, w: 7, h: 0.3, fontSize: 10, color: dark ? SOFT : C.accent6, margin: 0 } } });
pres.defineSlideMaster({
  title: "TITLE_DARK", background: { color: HEX.dk2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 2.35, w: CW, h: 1.2,
        fontSize: 48, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 3.65, w: CW, h: 0.7,
        fontSize: 22, color: SOFT, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT", background: { color: HEX.lt1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.35, w: CW, h: 0.85,
        fontSize: 36, bold: true, color: C.text2, valign: "middle", align: "left", margin: 0 }, text: "" } },
    footer(false),
  ],
  slideNumber: { x: W - M - 0.6, y: 7.0, w: 0.6, h: 0.3, fontSize: 10, color: C.accent6, align: "right" },
});
pres.defineSlideMaster({
  title: "CONTENT_DARK", background: { color: HEX.dk2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.35, w: CW, h: 0.85,
        fontSize: 36, bold: true, color: C.background1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    footer(true),
  ],
  slideNumber: { x: W - M - 0.6, y: 7.0, w: 0.6, h: 0.3, fontSize: 10, color: SOFT, align: "right" },
});

// ------------------------------------------------------------------ helpers
let objId = 0;
const nm = (s) => `${s}-${++objId}`;
function text(slide, t, o) {
  slide.addText(t, { isTextBox: true, margin: 0, fontSize: 16, color: C.text1, valign: "top", objectName: nm("text"), ...o });
}
function card(slide, x, y, w, h, fill = C.background2) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: fill },
    rectRadius: 0.12, objectName: nm("card") });
}
// the motif: a task chip, like the T1..T8 boxes in the queue
function chip(slide, x, y, label, fill = C.accent1, w = 0.6, h = 0.5, fontSize = 14, color = C.background1, fontFace) {
  slide.addText(label, { shape: pres.shapes.ROUNDED_RECTANGLE, x, y, w, h, rectRadius: 0.08,
    fill: { color: fill }, line: { color: fill }, color, fontSize, bold: true, align: "center",
    valign: "middle", margin: 0, fontFace, objectName: nm("chip") });
}
function arrow(slide, x, y, w, color = C.accent6) {
  slide.addShape(pres.shapes.RIGHT_ARROW, { x, y, w, h: 0.28, fill: { color }, line: { color }, objectName: nm("arrow") });
}
function bullets(slide, items, o) {
  slide.addText(items.map((t, i) => ({ text: t, options: { bullet: { indent: 18 }, breakLine: i < items.length - 1 } })),
    { isTextBox: true, margin: 0, fontSize: 16, color: C.text1, valign: "top", paraSpaceAfter: 8, objectName: nm("list"), ...o });
}
function code(slide, lines, x, y, w, h, fontSize = 14) {
  slide.addText(lines.join("\n"), { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.1, x, y, w, h,
    fill: { color: HEX.dk2 }, line: { color: HEX.dk2 }, color: "E6EDF7", fontFace: MONO, fontSize,
    valign: "top", margin: [12, 14, 12, 14], objectName: nm("code") });
}
function png(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
function image(slide, file, x, y, w, alt) {
  const s = png(file);
  slide.addImage({ path: file, x, y, w, h: w * s.h / s.w, altText: alt, objectName: nm("image") });
  return w * s.h / s.w;
}
function stat(slide, x, y, w, big, label, color) {
  text(slide, big, { x, y, w, h: 0.8, fontSize: 40, bold: true, color, fontFace: THEME.headFontFace });
  text(slide, label, { x, y: y + 0.82, w, h: 0.6, fontSize: 14, color: C.accent6 });
}

// ------------------------------------------------------------------ data
function readCsv(f) {
  const lines = fs.readFileSync(f, "utf8").trim().split(/\r?\n/);
  const head = lines[0].split(",");
  return lines.slice(1).map((l) => {
    const cells = l.match(/("([^"]*)"|[^,]+)/g).map((c) => c.replace(/^"|"$/g, ""));
    const o = {}; head.forEach((h, i) => (o[h] = cells[i])); return o;
  });
}
const sp = readCsv(path.join(RES, "speedup.csv"));
const gran = readCsv(path.join(RES, "granularity.csv"));
const sch = readCsv(path.join(RES, "schedule.csv"));
const over = readCsv(path.join(RES, "oversubscribe", "speedup.csv"));
const reps = [1, 2, 3].map((k) => readCsv(path.join(RES, `repeat${k}`, "speedup.csv")));
const at4 = (rows) => rows.find((r) => r.threads === "4");
const runs4 = [at4(sp), at4(over), ...reps.map(at4)];
const rng = (key) => [Math.min(...runs4.map((r) => +r[key])), Math.max(...runs4.map((r) => +r[key]))];
const [pLo, pHi] = rng("pool_speedup"), [oLo, oHi] = rng("omp_speedup");
const x2 = (v) => `${Number(v).toFixed(2)}x`;
const bench = fs.readFileSync(path.join(RES, "bench_output.txt"), "utf8");
const f = bench.match(/measured serial fraction f = ([0-9.]+)/)[1];
const kfs = sp.filter((r) => r.threads !== "1").flatMap((r) => [+r.pool_karp_flatt, +r.omp_karp_flatt]);
const demo = fs.readFileSync(path.join(RES, "demo_output.txt"), "utf8").trimEnd().split(/\r?\n/);
const chartText = { catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", legendFontFace: "+mn-lt",
  titleFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", catAxisTitleFontFace: "+mn-lt", valAxisTitleFontFace: "+mn-lt",
  catAxisLabelFontSize: 12, valAxisLabelFontSize: 12, legendFontSize: 12, catAxisLabelColor: HEX.accent6,
  valAxisLabelColor: HEX.accent6, catAxisTitleColor: HEX.accent6, valAxisTitleColor: HEX.accent6,
  catAxisTitleFontSize: 12, valAxisTitleFontSize: 12, titleFontSize: 14, titleColor: HEX.dk1 };

// ================================================================== slides
// 1 ---------------------------------------------------------------- title
pres.addSection({ title: "Introduction" });
let s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "Introduction" });
["T1", "T2", "T3", "T4", "T5", "T6"].forEach((t, i) =>
  chip(s, M + i * 0.75, 1.2, t, i < 4 ? C.accent1 : C.accent2, 0.6, 0.5, 14));
s.addText("Thread Pools and OpenMP", { placeholder: "title" });
s.addText("Reusing threads, comparing with OpenMP, and testing Amdahl's law", { placeholder: "body" });
text(s, "Topic 01  ·  Group 7", { x: M, y: 4.75, w: 8, h: 0.4, fontSize: 18, bold: true, color: C.accent2 });
text(s, "Syed Ali Asghar   ·   Waniya Khan", { x: M, y: 5.2, w: 8, h: 0.5, fontSize: 22, color: C.background1 });
text(s, "CS-330 Operating Systems  ·  Dr. Sana Nasim  ·  Lab Engineer: Mr. Muhammad Ali", { x: M, y: 6.45, w: CW, h: 0.4, fontSize: 14, color: SOFT });
s.addNotes("Time: about 30 s. Suggested speaker: Syed Ali Asghar.\nIntroduce the group and the topic: Topic 01, Thread Pools and OpenMP (Operating System Concepts, Section 4.5). Say in one sentence what we built: a thread pool in C, the same job in OpenMP, and a comparison of the measured speedup with Amdahl's law.");

// 2 ---------------------------------------------------------------- problem
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Introduction" });
s.addText("Why not one thread per task?", { placeholder: "title" });
const cw2 = (CW - 0.4) / 2;
[[M, "Thread per task", C.accent6], [M + cw2 + 0.4, "Thread pool", C.accent1]].forEach(([x, head, col], k) => {
  card(s, x, 1.5, cw2, 3.95);
  text(s, head, { x: x + 0.35, y: 1.75, w: cw2 - 0.7, h: 0.5, fontSize: 22, bold: true, color: col });
  if (k === 0) {
    chip(s, x + 0.35, 2.5, "create", C.accent6, 1.1, 0.5, 13);
    arrow(s, x + 1.55, 2.61, 0.4);
    chip(s, x + 2.05, 2.5, "run", C.accent2, 0.9, 0.5, 13);
    arrow(s, x + 3.05, 2.61, 0.4);
    chip(s, x + 3.55, 2.5, "destroy", C.accent6, 1.2, 0.5, 13);
    text(s, "...repeated for every single task", { x: x + 0.35, y: 3.1, w: cw2 - 0.7, h: 0.35, fontSize: 13, italic: true, color: C.accent6 });
    bullets(s, ["Every task pays for pthread_create() and pthread_join()",
      "1,000 tasks at once means 1,000 threads and 1,000 stacks",
      "CPUs spend time switching threads instead of working"], { x: x + 0.35, y: 3.65, w: cw2 - 0.7, h: 2.5 });
  } else {
    ["T1", "T2", "T3"].forEach((t, i) => chip(s, x + 0.35 + i * 0.7, 2.5, t, C.accent1, 0.6, 0.5, 13));
    arrow(s, x + 2.5, 2.61, 0.45);
    ["W1", "W2", "W3", "W4"].forEach((t, i) => chip(s, x + 3.1 + i * 0.62, 2.5, t, C.text2, 0.52, 0.5, 12));
    text(s, "...workers are created once and reused", { x: x + 0.35, y: 3.1, w: cw2 - 0.7, h: 0.35, fontSize: 13, italic: true, color: C.accent6 });
    bullets(s, ["N worker threads are created once, at start-up",
      "Tasks wait in a queue; idle workers sleep, using no CPU",
      "Never more than N threads run at the same time"], { x: x + 0.35, y: 3.65, w: cw2 - 0.7, h: 2.5 });
  }
});
s.addText([{ text: "Textbook benefits (§4.5.1):  ", options: { bold: true, color: C.accent4 } },
  { text: "faster service  ·  a limit on the number of threads  ·  the task is separated from how it runs" }],
  { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.1, x: M, y: 5.75, w: CW, h: 0.85, fill: { color: HEX.dk2 }, line: { color: HEX.dk2 },
    color: C.background1, fontSize: 16, valign: "middle", margin: [20, 20, 0, 0], objectName: nm("band") });
s.addNotes("Time: about 1 min. Suggested speaker: Syed Ali Asghar.\nThe problem: creating a thread per task is expensive (kernel call, new stack, cleanup) and unbounded (a burst of requests creates a burst of threads). A thread pool creates N workers once; tasks go into a queue; idle workers sleep on a condition variable. This is the textbook's list of benefits in Section 4.5.1: faster service, a limit on the number of threads, and separating the task from how it is run.");

// 3 ---------------------------------------------------------------- how it works
pres.addSection({ title: "Concept" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Concept" });
s.addText("How a thread pool works", { placeholder: "title" });
const ih = image(s, path.join(DIAG, "architecture.png"), M, 1.55, 7.7, "Thread pool design: the main thread submits tasks to a FIFO queue; four worker threads take tasks from the head; tp_wait waits on all_done.");
text(s, "The main thread is the producer and the workers are the consumers: the bounded-buffer problem (§7.1.1).", { x: M, y: 1.55 + ih + 0.25, w: 7.7, h: 0.6, fontSize: 14, color: C.accent6 });
card(s, 8.7, 1.5, W - M - 8.7, 4.95);
text(s, "Used in real systems", { x: 8.95, y: 1.7, w: 3.6, h: 0.45, fontSize: 18, bold: true, color: C.text2 });
[["Java", "ExecutorService, newFixedThreadPool()"],
 ["Windows", "Thread pool API: SubmitThreadpoolWork()"],
 ["Linux kernel", "workqueues, run by kworker threads"],
 ["macOS / iOS", "Grand Central Dispatch queues"],
 ["OpenMP", "libgomp keeps its thread team alive"]].forEach(([a, b], i) => {
  const y = 2.3 + i * 0.8;
  chip(s, 8.95, y + 0.08, "", i === 4 ? C.accent2 : C.accent1, 0.3, 0.3);
  text(s, a, { x: 9.45, y, w: 3.2, h: 0.32, fontSize: 15, bold: true });
  text(s, b, { x: 9.45, y: y + 0.32, w: 3.2, h: 0.4, fontSize: 13, color: C.accent6 });
});
s.addNotes("Time: about 1 min 15 s. Suggested speaker: Syed Ali Asghar.\nWalk through the diagram from left to right: the main thread submits tasks with tp_submit; they wait in a FIFO linked list protected by one mutex; each worker takes the task at the head, runs it without holding the lock, and writes its result into its own slot. tp_wait sleeps on the all_done condition variable until the queue is empty and nothing is running. Real systems: Java ExecutorService, the Windows thread pool API, Linux kernel workqueues (kworker threads), Apple's Grand Central Dispatch, and OpenMP's own runtime.");

// 4 ---------------------------------------------------------------- OpenMP
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Concept" });
s.addText("OpenMP: a parallel loop in one line", { placeholder: "title" });
code(s, ["#pragma omp parallel for \\", "        schedule(dynamic, 1) reduction(+:total)",
  "for (long i = 0; i < chunks; i++)", "    total += count_primes(lo[i], hi[i]);"], M, 1.55, 7.3, 1.75, 16);
text(s, "The compiler and runtime create the threads, split the loop and add up the private totals.", { x: M, y: 3.45, w: 7.3, h: 0.6, fontSize: 15, color: C.accent6 });
[["static", "equal blocks fixed in advance", C.accent6], ["dynamic", "next block to whichever thread is free", C.accent2], ["guided", "big blocks first, smaller ones later", C.accent1]].forEach(([a, b, col], i) => {
  const x = M + i * 2.5;
  card(s, x, 4.35, 2.3, 1.9);
  text(s, a, { x: x + 0.2, y: 4.55, w: 1.9, h: 0.4, fontSize: 18, bold: true, color: col, fontFace: MONO });
  text(s, b, { x: x + 0.2, y: 5.05, w: 1.9, h: 1.0, fontSize: 14 });
});
// fork-join sketch
text(s, "Fork-join model", { x: 8.7, y: 1.55, w: 4, h: 0.4, fontSize: 18, bold: true, color: C.text2 });
s.addShape(pres.shapes.RECTANGLE, { x: 8.7, y: 3.33, w: 0.9, h: 0.24, fill: { color: C.text2 }, line: { color: C.text2 }, objectName: nm("master") });
s.addShape(pres.shapes.RECTANGLE, { x: 11.75, y: 3.33, w: 0.95, h: 0.24, fill: { color: C.text2 }, line: { color: C.text2 }, objectName: nm("master") });
[2.45, 3.0, 3.55, 4.1].forEach((y, i) => {
  const ty = y + 0.12;   // centre of this thread's bar
  s.addShape(pres.shapes.LINE, { x: 9.6, y: Math.min(ty, 3.45), w: 0.45, h: Math.abs(ty - 3.45), flipV: ty < 3.45, line: { color: C.accent6, width: 1.5 }, objectName: nm("fork") });
  s.addShape(pres.shapes.RECTANGLE, { x: 10.05, y, w: 1.25, h: 0.24, fill: { color: C.accent2 }, line: { color: C.accent2 }, objectName: nm("thread") });
  s.addShape(pres.shapes.LINE, { x: 11.3, y: y + 0.12 < 3.45 ? y + 0.12 : 3.45, w: 0.45, h: Math.abs(y + 0.12 - 3.45), flipV: y + 0.12 > 3.45, line: { color: C.accent6, width: 1.5 }, objectName: nm("join") });
});
text(s, "fork", { x: 9.45, y: 4.55, w: 0.8, h: 0.3, fontSize: 13, color: C.accent6, align: "center" });
text(s, "join", { x: 11.15, y: 4.55, w: 0.8, h: 0.3, fontSize: 13, color: C.accent6, align: "center" });
text(s, "The thread team is kept between parallel regions, so libgomp is itself a thread pool.", { x: 8.7, y: 5.1, w: 4.0, h: 1.1, fontSize: 14, color: C.text1 });
s.addNotes("Time: about 1 min. Suggested speaker: Syed Ali Asghar.\nOpenMP (Section 4.5.3) gives the same benefit without writing the pool yourself. One pragma makes the loop parallel; reduction gives each thread a private total; schedule decides how iterations are handed out. static = equal blocks decided in advance; dynamic = the next block goes to whichever thread is free (this is what our pool does); guided = large blocks first, smaller later. OpenMP follows the fork-join model, and GCC's libgomp keeps the team of threads alive between parallel regions.");

// 5 ---------------------------------------------------------------- Amdahl
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Concept" });
s.addText("Amdahl's law sets the limit", { placeholder: "title" });
card(s, M, 1.55, 7.9, 1.3);
text(s, "speedup(p)  ≤  1 / ( f + (1 − f) / p )", { x: M + 0.3, y: 1.7, w: 7.3, h: 0.65, fontSize: 30, bold: true, color: C.text2, fontFace: "Cambria Math" });
text(s, "f = serial fraction of the 1-thread run time      p = number of processors", { x: M + 0.3, y: 2.38, w: 7.3, h: 0.35, fontSize: 14, color: C.accent6 });
const unit = 0.45, bx = M + 1.3, bh = 0.6;
[[1, "1 core"], [2, "2 cores"], [4, "4 cores"]].forEach(([p, label], i) => {
  const y = 3.25 + i * 0.95, pw = unit * 9 / p, t = 1 + 9 / p;
  text(s, label, { x: M, y: y + 0.12, w: 1.2, h: 0.4, fontSize: 16 });
  s.addShape(pres.shapes.RECTANGLE, { x: bx, y, w: unit, h: bh, fill: { color: C.accent2 }, line: { color: C.background1, width: 1 }, objectName: nm("serial") });
  for (let k = 0; k < p; k++)
    s.addShape(pres.shapes.RECTANGLE, { x: bx + unit + 0.05, y: y + k * bh / p, w: pw, h: bh / p, fill: { color: C.accent1 }, line: { color: C.background1, width: 1 }, objectName: nm("parallel") });
  text(s, [{ text: `${(10 / t).toFixed(2)}x`, options: { bold: true } }, { text: `   time ${t.toFixed(2)}`, options: { color: C.accent6 } }],
    { x: bx + unit + pw + 0.25, y: y + 0.12, w: 2.2, h: 0.4, fontSize: 16 });
});
s.addShape(pres.shapes.RECTANGLE, { x: bx, y: 6.2, w: 0.3, h: 0.3, fill: { color: C.accent2 }, line: { color: C.accent2 }, objectName: nm("key") });
text(s, "serial 10%: cannot be split", { x: bx + 0.4, y: 6.2, w: 2.8, h: 0.3, fontSize: 14 });
s.addShape(pres.shapes.RECTANGLE, { x: bx + 3.3, y: 6.2, w: 0.3, h: 0.3, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: nm("key") });
text(s, "parallel 90%: shared by the cores", { x: bx + 3.7, y: 6.2, w: 3.2, h: 0.3, fontSize: 14 });
stat(s, 9.0, 1.6, 3.7, "10%", "serial code means at most 10x, on any number of cores", C.accent2);
stat(s, 9.0, 3.3, 3.7, "3.08x", "best possible on 4 cores with 10% serial code (not 4x)", C.accent1);
text(s, "Karp–Flatt metric: e = (1/S − 1/p) / (1 − 1/p) is the serial fraction that would explain a measured speedup S. If e > f, the rest is overhead.", { x: 9.0, y: 5.0, w: 3.7, h: 1.5, fontSize: 14 });
s.addNotes("Time: about 1 min. Suggested speaker: Syed Ali Asghar.\nAmdahl's law (Section 4.2): if a fraction f of the run time is serial, p processors can give at most 1 / (f + (1 - f)/p). The serial part does not shrink, so the speedup can never exceed 1/f. With 10% serial code: 4 cores give at most 3.08x, and no machine can give more than 10x. Amdahl's law ignores overhead, so we also use the Karp-Flatt metric: it works backwards from a measured speedup to the serial fraction that would explain it. If it is bigger than the real serial fraction, the difference is overhead.");

// 6 ---------------------------------------------------------------- design
pres.addSection({ title: "Our design" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Our design" });
s.addText("Our design: data and signals", { placeholder: "title" });
text(s, "API", { x: M, y: 1.55, w: 1, h: 0.4, fontSize: 16, bold: true, color: C.accent6 });
[["tp_create(n, cap)", 2.45], ["tp_submit(fn, arg)", 2.55], ["tp_wait()", 1.6], ["tp_destroy(mode)", 2.4]].reduce((x, [t, w]) => {
  chip(s, x, 1.5, t, C.text2, w, 0.5, 14, C.background1, MONO); return x + w + 0.25; }, M + 0.75);
const cv = [["not_empty", "Idle workers wait here while the queue is empty", "tp_submit() wakes one worker"],
  ["not_full", "tp_submit() waits here while a bounded queue is full", "a worker that took a task"],
  ["all_done", "tp_wait() waits here until no work is left", "the worker that finishes the last task"]];
const cw6 = (CW - 0.6) / 3;
cv.forEach(([n, waits, sig], i) => {
  const x = M + i * (cw6 + 0.3);
  card(s, x, 2.35, cw6, 2.45);
  text(s, n, { x: x + 0.25, y: 2.55, w: cw6 - 0.5, h: 0.45, fontSize: 20, bold: true, color: C.accent1, fontFace: MONO });
  text(s, waits, { x: x + 0.25, y: 3.1, w: cw6 - 0.5, h: 0.8, fontSize: 15 });
  text(s, [{ text: "Signalled by: ", options: { bold: true } }, { text: sig }], { x: x + 0.25, y: 3.95, w: cw6 - 0.5, h: 0.75, fontSize: 14, color: C.accent6 });
});
text(s, "Shared state, protected by one mutex", { x: M, y: 5.05, w: 6, h: 0.4, fontSize: 16, bold: true, color: C.text2 });
bullets(s, ["Task = { fn, arg, next } in a FIFO linked list (O(1) add and remove)",
  "Counters: queue_len, active (tasks running now), shutdown flag"], { x: M, y: 5.5, w: 5.9, h: 1.3, fontSize: 14 });
text(s, "The CPU-heavy job", { x: 6.85, y: 5.05, w: 5.8, h: 0.4, fontSize: 16, bold: true, color: C.text2 });
bullets(s, ["Serial phase: dependent steps, 10% of the 1-thread time",
  "Parallel phase: count primes below 6,000,000 in 256 chunks"], { x: 6.85, y: 5.5, w: 5.9, h: 1.3, fontSize: 14 });
s.addNotes("Time: about 1 min. Suggested speaker: Waniya Khan.\nThe public API has four functions. Inside, one mutex protects the queue and the counters, and three condition variables let threads sleep instead of spinning: not_empty for idle workers, not_full for a submitter when the bounded queue is full (our back-pressure extension), and all_done for tp_wait. The job has a serial phase (a chain where each step needs the previous result) and a parallel phase (counting primes below 6 million by trial division, in 256 chunks, so the answer 412,849 is known). Each chunk writes to its own 64-byte slot to avoid false sharing.");

// 7 ---------------------------------------------------------------- worker loop
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Our design" });
s.addText("The worker loop", { placeholder: "title" });
code(s, ["lock(mutex)", "loop:", "  while queue empty and not shutdown:", "      wait(not_empty, mutex)",
  "  if shutdown and queue empty: break", "  task = take from head", "  active++", "  unlock(mutex)",
  "  task.fn(task.arg)     // no lock held", "  lock(mutex)", "  active--",
  "  if queue empty and active == 0:", "      broadcast(all_done)", "unlock(mutex)"], M, 1.55, 6.3, 5.1, 15);
[["1", "Wait in a while loop, not an if", "A woken thread may find the task already taken, and POSIX allows spurious wake-ups."],
 ["2", "Run the task without the lock", "Otherwise only one worker could work at a time."],
 ["3", "Done = empty queue AND active == 0", "Tasks may still be running, or may submit more tasks."]].forEach(([n, h, b], i) => {
  const y = 1.6 + i * 1.7;
  chip(s, 7.3, y, n, C.accent2, 0.55, 0.55, 18);
  text(s, h, { x: 8.1, y: y - 0.02, w: 4.6, h: 0.45, fontSize: 18, bold: true, color: C.text2 });
  text(s, b, { x: 8.1, y: y + 0.48, w: 4.6, h: 0.9, fontSize: 15, color: C.text1 });
});
s.addNotes("Time: about 1 min. Suggested speaker: Waniya Khan.\nThis is the heart of the pool. Three rules examiners ask about: (1) always wait inside a while loop, because pthreads allows spurious wake-ups and another worker may already have taken the task; (2) run the task without holding the lock, or the workers would run one at a time; (3) the work is only finished when the queue is empty AND no task is running, because a running task can still submit new tasks. tp_wait must not be called from inside a task, because that task would wait for itself.");

// 8 ---------------------------------------------------------------- live demo
pres.addSection({ title: "Demo" });
s = pres.addSlide({ masterName: "CONTENT_DARK", sectionTitle: "Demo" });
s.addText("Live demo", { placeholder: "title" });
[["make", "build bench, tests and demo"], ["./tests", "30 checks, edge cases"], ["./demo 3 10 4", "3 workers, 10 tasks, queue 4"], ["./bench", "pool vs OpenMP vs Amdahl"]].forEach(([c, d], i) => {
  const y = 1.65 + i * 1.05;
  chip(s, M, y, "$ " + c, C.accent1, 2.7, 0.55, 15, C.background1, MONO);
  text(s, d, { x: M + 2.9, y: y + 0.1, w: 2.6, h: 0.45, fontSize: 15, color: C.background1 });
});
text(s, "Backup: screen recording of the same run", { x: M, y: 6.1, w: 5.4, h: 0.4, fontSize: 14, italic: true, color: SOFT });
const demoLines = demo.slice(2, 13).concat(["...", demo[demo.length - 3], demo[demo.length - 2]]);
s.addText(demoLines.join("\n"), { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.1, x: 6.2, y: 1.55, w: W - M - 6.2, h: 5.0,
  fill: { color: "0E1626" }, line: { color: "2B3B55" }, color: "C9F0D8", fontFace: MONO, fontSize: 12, valign: "top", margin: [12, 14, 12, 14], objectName: nm("terminal") });
s.addNotes("Time: about 2 min 30 s (the live demo). Suggested speaker: both (one types, one explains).\nIn Kali: cd ~/thread_pool_project, then make, ./tests (show 30 passed), then ./demo 3 10 4. Point out: workers W1-W3 start tasks as soon as they are submitted; the main thread prints 'had to wait: queue was full' when the bounded queue of 4 is full; each worker picks up a new task as soon as it finishes; the total 664,579 is the known number of primes below 10 million. Then run ./bench -r 1 to show the speedup table (about 30 seconds; plain ./bench repeats each run 3 times and takes about 1 minute). Whole talk: about 12 minutes, then 3 minutes of questions. If anything fails, play the screen recording.");

// 9 ---------------------------------------------------------------- testing
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Demo" });
s.addText("Testing: 30 checks, all pass", { placeholder: "title" });
stat(s, M, 1.55, 3.6, "30 / 30", "correctness and edge-case checks pass", C.accent1);
stat(s, M + 4.1, 1.55, 3.6, "25", "runs in a row with no failure (threads are not deterministic)", C.accent1);
stat(s, M + 8.2, 1.55, 3.9, "0", "data races (ThreadSanitizer); ASan and UBSan clean", C.accent2);
const tests = ["tp_wait() with no tasks returns at once", "100,000 tiny tasks each run exactly once",
  "1 worker keeps FIFO order", "Bounded queue (capacity 2) blocks the submitter",
  "Tasks that submit tasks: tp_wait() waits for all", "Graceful vs immediate shutdown",
  "Submit during shutdown is refused (-1)", "Pool = OpenMP = serial: 41,538 primes"];
card(s, M, 3.75, CW, 2.85);
tests.forEach((t, i) => {
  const col = i % 2, row = Math.floor(i / 2);
  const x = M + 0.35 + col * (CW / 2), y = 4.0 + row * 0.62;
  chip(s, x, y + 0.04, "", C.accent1, 0.26, 0.26);
  text(s, t, { x: x + 0.45, y, w: CW / 2 - 0.9, h: 0.4, fontSize: 15 });
});
s.addNotes("Time: about 30 s. Suggested speaker: Waniya Khan.\n./tests runs 30 checks in 15 groups; all pass. Because thread bugs can appear only now and then, we ran it 25 times in a row, and also built it with AddressSanitizer + UndefinedBehaviorSanitizer (no memory errors or leaks) and ThreadSanitizer (no data races in the pool). Edge cases include waiting with no tasks, 100,000 tiny tasks, FIFO order, the bounded queue, nested submissions, both shutdown modes, and invalid arguments such as tp_create(0).");

// 10 --------------------------------------------------------------- speedup
pres.addSection({ title: "Results" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Results" });
s.addText("Speedup vs Amdahl's law", { placeholder: "title" });
const labels = sp.map((r) => r.threads);
s.addChart(pres.charts.LINE, [
  { name: "Thread pool", labels, values: sp.map((r) => +(+r.pool_speedup).toFixed(2)) },
  { name: "OpenMP", labels, values: sp.map((r) => +(+r.omp_speedup).toFixed(2)) },
  { name: "Amdahl (predicted)", labels, values: sp.map((r) => +(+r.amdahl_speedup).toFixed(2)) },
  { name: "Ideal", labels, values: labels.map(Number) },
], { x: M, y: 1.5, w: 7.6, h: 5.2, ...chartText,
  chartColors: [HEX.accent1, HEX.accent2, HEX.accent6, "B8C0CC"], lineSize: 2.5, lineDataSymbol: "circle", lineDataSymbolSize: 8,
  showLegend: true, legendPos: "b", valAxisMinVal: 0, valAxisMaxVal: 4.5, valAxisMajorUnit: 0.5, valAxisLabelFormatCode: "0.0\"x\"",
  showCatAxisTitle: true, catAxisTitle: "Threads", showValAxisTitle: true, valAxisTitle: "Speedup T(1) / T(p)",
  valGridLine: { color: "E3E7ED", size: 0.75 }, catGridLine: { style: "none" },
  showTitle: true, title: `N = 6,000,000 · 256 chunks · serial fraction f = ${f}`, objectName: nm("chart-speedup") });
stat(s, 8.75, 1.55, 1.9, x2(at4(sp).pool_speedup), "thread pool, 4 threads", C.accent1);
stat(s, 10.85, 1.55, 1.9, x2(at4(sp).omp_speedup), "OpenMP, 4 threads", C.accent2);
stat(s, 8.75, 3.05, 3.9, x2(at4(sp).amdahl_speedup), "Amdahl's prediction for 4 threads", C.accent6);
bullets(s, [`Pool ≈ OpenMP: over 5 runs ${x2(pLo)}–${x2(pHi)} vs ${x2(oLo)}–${x2(oHi)}`,
  `Below Amdahl: Karp–Flatt ${Math.min(...kfs).toFixed(2)}–${Math.max(...kfs).toFixed(2)} > f = ${f}, so the rest is overhead (VM, slow cores, last chunks)`,
  "5–8 threads on 4 CPUs stay at about 2.5x"], { x: 8.75, y: 4.6, w: 3.95, h: 2.2, fontSize: 14, paraSpaceAfter: 6 });
s.addNotes(`Time: about 1 min. Suggested speaker: Waniya Khan.\nMeasured in Kali Linux in VMware with 4 virtual CPUs. Serial baseline about 1.1 s, measured serial fraction f = ${f}. On 4 threads the pool reached ${x2(at4(sp).pool_speedup)} and OpenMP ${x2(at4(sp).omp_speedup)}, against Amdahl's ${x2(at4(sp).amdahl_speedup)}. Both stay below Amdahl's curve because it is an upper bound. Across five repeated runs the pool and OpenMP overlap, so they perform the same: both hand out one chunk at a time and libgomp is itself a pool. The gap to Amdahl is overhead: Karp-Flatt values are above 0.10; the VM shares the laptop, vCPUs may run on slower efficiency cores, and the last chunks are the most expensive. More threads than CPUs (5-8) do not help.`);

// 11 --------------------------------------------------------------- granularity + schedule
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Results" });
s.addText("How work is divided matters", { placeholder: "title" });
const short = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const gl = gran.map((r) => short(+r.chunks));
s.addChart(pres.charts.LINE, [
  { name: "Thread pool", labels: gl, values: gran.map((r) => +(+r.pool_speedup).toFixed(2)) },
  { name: "OpenMP dynamic,1", labels: gl, values: gran.map((r) => +(+r.omp_speedup).toFixed(2)) },
], { x: M, y: 1.5, w: 5.9, h: 4.3, ...chartText, chartColors: [HEX.accent1, HEX.accent2], lineSize: 2.5,
  lineDataSymbol: "circle", lineDataSymbolSize: 8, showLegend: true, legendPos: "b", valAxisMinVal: 0, valAxisMaxVal: 4,
  valAxisMajorUnit: 1, valAxisLabelFormatCode: "0\"x\"", showCatAxisTitle: true, catAxisTitle: "Number of tasks",
  valGridLine: { color: "E3E7ED", size: 0.75 }, catGridLine: { style: "none" },
  showTitle: true, title: "Task size (4 threads)", objectName: nm("chart-granularity") });
const sl = sch.map((r) => r.schedule.replace(" (one block/thread)", " (1 block each)"));
s.addChart(pres.charts.BAR, [
  { name: "OpenMP", labels: sl, values: sch.map((r) => (r.schedule.startsWith("pool") ? 0 : +(+r.speedup).toFixed(2))) },
  { name: "Thread pool", labels: sl, values: sch.map((r) => (r.schedule.startsWith("pool") ? +(+r.speedup).toFixed(2) : 0)) },
], { x: 6.85, y: 1.5, w: 5.85, h: 4.3, ...chartText, barDir: "bar", barGrouping: "stacked", barGapWidthPct: 45,
  chartColors: [HEX.accent2, HEX.accent1], catAxisOrientation: "maxMin", valAxisMinVal: 0, valAxisMaxVal: 4,
  valAxisMajorUnit: 1, valAxisLabelFormatCode: "0\"x\"", showValue: true, dataLabelPosition: "inEnd",
  dataLabelFormatCode: "0.00\"x\";;", dataLabelColor: "FFFFFF", dataLabelFontSize: 11, showLegend: true, legendPos: "b",
  valGridLine: { color: "E3E7ED", size: 0.75 }, catGridLine: { style: "none" },
  showTitle: true, title: "Scheduling an uneven loop (4 threads)", objectName: nm("chart-schedule") });
text(s, "1 task: no speedup. 1 per thread: uneven (2.3x). 262k tiny tasks: lock and malloc overhead (2.8x).", { x: M, y: 5.95, w: 5.9, h: 0.75, fontSize: 14 });
text(s, "Equal static blocks are worst; dynamic with blocks of 1,000 is best (3.52x). Our pool shows the same pattern.", { x: 6.85, y: 5.95, w: 5.85, h: 0.75, fontSize: 14 });
s.addNotes("Time: about 45 s. Suggested speaker: Waniya Khan.\nExtensions. Left: with 4 threads we changed the number of tasks. One task cannot be shared; one task per thread is uneven because the chunk with the largest numbers takes longest; between about 64 and 32,768 tasks the load is balanced (about 3.0-3.2x); with 262,144 tiny tasks the cost of malloc, the lock and signalling shows up and all workers compete for one mutex. Right: OpenMP schedules on the same loop. static gives each thread one block and the last block is slowest (2.32x); dynamic,1 balances but pays for every iteration (2.90x); dynamic,1000 is best (3.52x). Our pool: 1 task per thread 2.89x, 64 tasks per thread 3.41x.");

// 12 --------------------------------------------------------------- wrap-up
pres.addSection({ title: "Wrap-up" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Wrap-up" });
s.addText("Limitations and next steps", { placeholder: "title" });
const cw12 = (CW - 0.6) / 3;
[["Limitations", C.accent2, ["One mutex for the whole queue", "Measured in a 4-CPU VM on a laptop with mixed fast and slow cores", "Fixed pool size; tasks cannot return values"]],
 ["What we would improve", C.accent1, ["Per-worker queues with work stealing", "Futures for return values; adaptive pool size", "Re-run on a lab machine with 8-16 cores"]]].forEach(([h, col, items], i) => {
  const x = M + i * (cw12 + 0.3);
  card(s, x, 1.5, cw12, 4.4);
  text(s, h, { x: x + 0.25, y: 1.7, w: cw12 - 0.5, h: 0.45, fontSize: 20, bold: true, color: col });
  bullets(s, items, { x: x + 0.25, y: 2.35, w: cw12 - 0.5, h: 3.4, fontSize: 15, paraSpaceAfter: 10 });
});
const rx = M + 2 * (cw12 + 0.3);
card(s, rx, 1.5, cw12, 4.4);
text(s, "References", { x: rx + 0.25, y: 1.7, w: cw12 - 0.5, h: 0.45, fontSize: 20, bold: true, color: C.text2 });
text(s, ["Silberschatz, Galvin, Gagne, Operating System Concepts, 10th ed., §4.2, §4.5.1, §4.5.3, §7.1.1, §7.3",
  "Linux man pages: pthread_create, pthread_cond_wait, clock_gettime",
  "OpenMP API specification 4.5",
  "G. M. Amdahl, AFIPS 1967",
  "A. H. Karp, H. P. Flatt, CACM 33(5), 1990"].map((t, i, a) => ({ text: t, options: { breakLine: i < a.length - 1 } })),
  { x: rx + 0.25, y: 2.35, w: cw12 - 0.5, h: 3.4, fontSize: 12, color: C.text1, paraSpaceAfter: 8 });
text(s, "Thank you. Questions?", { x: M, y: 6.15, w: CW, h: 0.55, fontSize: 24, bold: true, color: C.text2, align: "center" });
s.addNotes("Time: about 30 s, then questions. Suggested speaker: Syed Ali Asghar.\nSummary: the pool is correct (30 tests, sanitizers) and as fast as OpenMP; Amdahl's law predicted the shape of the curve and is an upper bound; how work is divided matters as much as how many threads are used. Limitations: one global lock, a 4-CPU VM, a fixed pool size and no return values. Next: work stealing, futures, adaptive size, and measurements on more cores. Then take questions; both members should be ready to explain any part of the code.");

// ------------------------------------------------------------------ write
(async () => {
  await pres.writeFile({ fileName: OUT });
  if (applyTheme) await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})().catch((e) => { console.error(e); process.exit(1); });
