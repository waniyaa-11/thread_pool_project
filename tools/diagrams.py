import sys, os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

OUT = sys.argv[1]
BLUE = "#257de0"; ORANGE = "#f47230"; TEXT = "#191919"; MUTED = "#666666"
FILL = "#f3f6fb"; EDGE = "#9aa7b8"; QFILL = "#cce3fd"; WFILL = "#eaf2fd"

def box(ax, x, y, w, h, text, fc=FILL, ec=EDGE, fs=12.5, bold=False, color=TEXT, r=0.02):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0.005,rounding_size={r}",
                                fc=fc, ec=ec, lw=1.4))
    ax.text(x + w/2, y + h/2, text, ha="center", va="center", fontsize=fs,
            color=color, fontweight="bold" if bold else "normal", linespacing=1.35)

def arrow(ax, x1, y1, x2, y2, color=BLUE, text=None, tx=0, ty=0, ls="-", fs=11.5, rad=0.0):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>", mutation_scale=14,
                                 color=color, lw=1.8, linestyle=ls,
                                 connectionstyle=f"arc3,rad={rad}"))
    if text:
        ax.text((x1+x2)/2 + tx, (y1+y2)/2 + ty, text, ha="center", va="center",
                fontsize=fs, color=MUTED)

# ---------------- architecture diagram ----------------
fig, ax = plt.subplots(figsize=(10, 5.6))
ax.set_xlim(0, 10); ax.set_ylim(-0.3, 5.6); ax.axis("off")

box(ax, 0.2, 2.35, 1.7, 1.3, "Main thread\n(serial phase,\nthen submits\nchunks)", bold=False, fs=12)
# queue
ax.text(4.3, 4.75, "Task queue (FIFO, one mutex)", ha="center",
        fontsize=12.5, color=TEXT, fontweight="bold")
qx = 3.05
for i, t in enumerate(["T8", "T7", "T6", "T5"]):
    box(ax, qx + i*0.85, 2.6, 0.75, 0.8, t, fc=QFILL, ec=BLUE, fs=12.5)
ax.text(qx + 0.37, 2.4, "tail", ha="center", fontsize=11, color=MUTED)
ax.text(qx + 3*0.85 + 0.37, 2.4, "head", ha="center", fontsize=11, color=MUTED)
ax.text(4.3, 4.0, "not_empty: idle workers sleep here\nnot_full: submit sleeps if queue is full",
        ha="center", va="center", fontsize=11, color=MUTED, linespacing=1.4)
arrow(ax, 1.9, 3.0, 3.03, 3.0, text="tp_submit()", ty=0.3, fs=10.5)

# workers
wx = 7.05
labels = ["Worker 1  runs T1", "Worker 2  runs T2", "Worker 3  runs T3", "Worker 4  runs T4"]
for i, l in enumerate(labels):
    y = 4.15 - i*0.95
    box(ax, wx, y, 2.25, 0.7, l, fc=WFILL, ec=BLUE, fs=12)
    arrow(ax, qx + 3*0.85 + 0.76, 3.0, wx - 0.02, y + 0.35, color=BLUE, rad=0.0)
ax.text(wx + 1.12, 4.98, "Worker threads (created once, reused)", ha="center", fontsize=12.5,
        color=TEXT, fontweight="bold")

# results + wait
box(ax, 7.05, 0.15, 2.25, 0.75, "results[i]\n(one slot per chunk)", fc="#fff4ec", ec=ORANGE, fs=11.5)
arrow(ax, wx + 1.12, 1.3, wx + 1.12, 0.92, color=ORANGE)
box(ax, 0.2, -0.05, 4.8, 1.2,
    "tp_wait(): main sleeps on all_done\nuntil the queue is empty and no task\nis running, then sums results[ ]",
    fc="#fff4ec", ec=ORANGE, fs=11.5)
arrow(ax, 1.05, 2.33, 1.05, 1.17, color=ORANGE, ls="--")
arrow(ax, 7.03, 0.52, 5.02, 0.62, color=ORANGE, ls="--", text="last task done:\nbroadcast(all_done)", ty=-0.4)
fig.savefig(os.path.join(OUT, "architecture.png"), dpi=200, bbox_inches="tight")
plt.close(fig)

# ---------------- Amdahl model diagram ----------------
fig, ax = plt.subplots(figsize=(10, 3.4))
ax.set_xlim(0, 10); ax.set_ylim(0, 3.4); ax.axis("off")
S = 1.0; P = 9.0; scale = 0.85
def row(y, label, p):
    ax.text(0.05, y + 0.25, label, ha="left", va="center", fontsize=12.5, color=TEXT)
    x0 = 1.6
    ax.add_patch(FancyBboxPatch((x0, y), S*scale, 0.5, boxstyle="square,pad=0", fc=ORANGE, ec="white", lw=2))
    w = P*scale/p
    for k in range(p):
        ax.add_patch(FancyBboxPatch((x0 + S*scale, y + k*(0.5/p)), w, 0.5/p,
                                    boxstyle="square,pad=0", fc=BLUE, ec="white", lw=1.5))
    total = S*scale + w
    sp = (S + P) / (S + P/p)
    ax.text(x0 + total + 0.15, y + 0.25, f"time = {S + P/p:.2f}   speedup = {sp:.2f}x",
            va="center", fontsize=12, color=MUTED)
row(2.5, "1 core", 1)
row(1.6, "2 cores", 2)
row(0.7, "4 cores", 4)
ax.add_patch(FancyBboxPatch((1.6, 0.05), 0.3, 0.25, boxstyle="square,pad=0", fc=ORANGE, ec="white"))
ax.text(2.0, 0.17, "serial part (10%) - cannot be split", va="center", fontsize=11.5, color=TEXT)
ax.add_patch(FancyBboxPatch((6.4, 0.05), 0.3, 0.25, boxstyle="square,pad=0", fc=BLUE, ec="white"))
ax.text(6.8, 0.17, "parallel part (90%) - shared between cores", va="center", fontsize=11.5, color=TEXT)
fig.savefig(os.path.join(OUT, "amdahl_model.png"), dpi=200, bbox_inches="tight")
plt.close(fig)
print("diagrams written")
