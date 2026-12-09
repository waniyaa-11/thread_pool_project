#!/usr/bin/env python3
"""
plot_results.py - Draw the graphs for the report and slides from results/*.csv.

CS-330 Operating Systems - Semester Project, Topic 01: Thread Pools and OpenMP

Usage:   python3 scripts/plot_results.py [results_dir]      (default: results)
Needs:   matplotlib  (Ubuntu: sudo apt install python3-matplotlib)
Output:  speedup.png, serial_sweep.png, granularity.png, schedule.png in the
         same folder. This script is optional: the C programs do not need it.
"""
import csv
import os
import sys

import matplotlib

matplotlib.use("Agg")  # draw to files, no window needed
import matplotlib.pyplot as plt

POOL = "#257de0"      # blue   - our thread pool
OMP = "#f47230"       # orange - OpenMP
MODEL = "#666666"     # gray   - Amdahl's law (a prediction, not a measurement)
IDEAL = "#b3b3b3"     # light gray - ideal linear speedup
TEXT = "#191919"
GRID = "#e6e6e6"

plt.rcParams.update({
    "font.size": 13,
    "axes.edgecolor": "#999999",
    "axes.labelcolor": TEXT,
    "xtick.color": "#666666",
    "ytick.color": "#666666",
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.grid": True,
    "grid.color": GRID,
    "grid.linewidth": 0.8,
    "legend.frameon": False,
    "savefig.dpi": 200,
    "savefig.bbox": "tight",
})


def read_csv(path):
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def label_end(ax, x, y, text, color_text=TEXT, dy=0):
    """Small direct label just right of the last point of a line."""
    ax.annotate(text, (x, y), xytext=(6, dy), textcoords="offset points",
                va="center", fontsize=12, color=color_text)


def plot_speedup(d):
    rows = read_csv(os.path.join(d, "speedup.csv"))
    p = [int(r["threads"]) for r in rows]
    pool = [float(r["pool_speedup"]) for r in rows]
    omp = [float(r["omp_speedup"]) for r in rows]
    amd = [float(r["amdahl_speedup"]) for r in rows]

    fig, ax = plt.subplots(figsize=(6.4, 4.2))
    ax.plot(p, p, ls=":", lw=1.5, color=IDEAL, label="Ideal (linear)")
    ax.plot(p, amd, ls="--", lw=2, color=MODEL, label="Amdahl's law (predicted)")
    ax.plot(p, pool, lw=2, marker="o", ms=7, color=POOL,
            mec="white", mew=1.5, label="Thread pool (measured)")
    ax.plot(p, omp, lw=2, marker="s", ms=7, color=OMP,
            mec="white", mew=1.5, label="OpenMP (measured)")
    # the higher line gets its label nudged up, the lower one down
    up, down = (8, -8) if pool[-1] >= omp[-1] else (-8, 8)
    label_end(ax, p[-1], pool[-1], f"pool {pool[-1]:.2f}x", dy=up)
    label_end(ax, p[-1], omp[-1], f"OpenMP {omp[-1]:.2f}x", dy=down)
    ax.set_xlabel("Threads (p)")
    ax.set_ylabel("Speedup  T(1) / T(p)")
    ax.set_title("Speedup: thread pool vs OpenMP vs Amdahl's law", loc="left",
                 fontsize=14, color=TEXT)
    ax.set_xticks(p)
    ax.set_ylim(0, max(p) + 0.5)
    ax.set_xlim(min(p) - 0.2, max(p) + 1.4)
    ax.legend(loc="upper left")
    fig.savefig(os.path.join(d, "speedup.png"))
    plt.close(fig)


def plot_serial(d):
    rows = read_csv(os.path.join(d, "serial_sweep.csv"))
    f = [100 * float(r["measured_f"]) for r in rows]
    pool = [float(r["pool_speedup"]) for r in rows]
    omp = [float(r["omp_speedup"]) for r in rows]
    amd = [float(r["amdahl_speedup"]) for r in rows]

    fig, ax = plt.subplots(figsize=(6.4, 4.2))
    ax.plot(f, amd, ls="--", lw=2, color=MODEL, label="Amdahl's law (predicted)")
    ax.plot(f, pool, lw=2, marker="o", ms=7, color=POOL, mec="white", mew=1.5,
            label="Thread pool (measured)")
    ax.plot(f, omp, lw=2, marker="s", ms=7, color=OMP, mec="white", mew=1.5,
            label="OpenMP (measured)")
    ax.set_xlabel("Serial fraction f (% of 1-thread run time)")
    ax.set_ylabel("Speedup on all threads")
    ax.set_title("More serial code, less speedup", loc="left", fontsize=14,
                 color=TEXT)
    ax.set_ylim(0, None)
    ax.legend(loc="upper right")
    fig.savefig(os.path.join(d, "serial_sweep.png"))
    plt.close(fig)


def plot_granularity(d):
    rows = read_csv(os.path.join(d, "granularity.csv"))
    c = [int(r["chunks"]) for r in rows]
    pool = [float(r["pool_speedup"]) for r in rows]
    omp = [float(r["omp_speedup"]) for r in rows]

    fig, ax = plt.subplots(figsize=(6.4, 4.2))
    ax.plot(c, pool, lw=2, marker="o", ms=7, color=POOL, mec="white", mew=1.5,
            label="Thread pool")
    ax.plot(c, omp, lw=2, marker="s", ms=7, color=OMP, mec="white", mew=1.5,
            label="OpenMP dynamic,1")
    ax.set_xscale("log")
    ticks = [1, 10, 100, 1000, 10000, 100000]
    ax.set_xticks(ticks)
    ax.set_xticklabels(["1", "10", "100", "1k", "10k", "100k"])
    ax.minorticks_off()
    ax.set_xlabel("Number of tasks (log scale)")
    ax.set_ylabel("Speedup on all threads")
    ax.set_title("Task size: too few tasks vs too many", loc="left",
                 fontsize=14, color=TEXT)
    ax.set_ylim(0, None)
    ax.legend(loc="lower center")
    fig.savefig(os.path.join(d, "granularity.png"))
    plt.close(fig)


def plot_schedule(d):
    rows = read_csv(os.path.join(d, "schedule.csv"))
    names = [r["schedule"] for r in rows]
    sp = [float(r["speedup"]) for r in rows]
    colors = [POOL if n.startswith("pool") else OMP for n in names]

    fig, ax = plt.subplots(figsize=(6.4, 3.8))
    y = list(range(len(names)))[::-1]
    ax.barh(y, sp, height=0.6, color=colors, edgecolor="white", linewidth=2)
    for yi, v in zip(y, sp):
        ax.text(v + 0.04, yi, f"{v:.2f}x", va="center", fontsize=12, color=TEXT)
    ax.set_yticks(y)
    ax.set_yticklabels(names)
    ax.set_xlabel("Speedup on all threads")
    ax.set_title("Scheduling an uneven loop", loc="left", fontsize=14,
                 color=TEXT)
    ax.grid(axis="y", visible=False)
    ax.set_xlim(0, max(sp) * 1.18)
    from matplotlib.patches import Patch
    ax.legend(handles=[Patch(color=OMP, label="OpenMP"),
                       Patch(color=POOL, label="Thread pool")],
              loc="upper center", bbox_to_anchor=(0.5, -0.17), ncol=2)
    fig.savefig(os.path.join(d, "schedule.png"))
    plt.close(fig)


def main():
    d = sys.argv[1] if len(sys.argv) > 1 else "results"
    for name, fn in [("speedup.csv", plot_speedup),
                     ("serial_sweep.csv", plot_serial),
                     ("granularity.csv", plot_granularity),
                     ("schedule.csv", plot_schedule)]:
        if os.path.exists(os.path.join(d, name)):
            fn(d)
            print("wrote", os.path.join(d, name.replace(".csv", ".png")))
        else:
            print("skipped", name, "(not found)")


if __name__ == "__main__":
    main()
