# How to open the project and make it work

Step by step, from switching on Kali to presenting.

## A. Open the project (Kali Linux in VMware)

1. Open **VMware Workstation**.
2. In the Library, click **Debian 12.x 64-bit** → **Power on this virtual machine**.
   (Not listed? **File → Open** → `D:\KALI LINUX\Debian 12.x 64-bit.vmx`.
   If VMware asks whether you moved or copied it, choose **I Moved It**.)
3. Log in.
4. Open a **Terminal** (Kali menu → Terminal Emulator).
5. Go to the project:
   ```
   cd ~/thread_pool_project
   ls
   ```
   You should see `Makefile  README.md  src  results  scripts`.

On a new machine, get the code first:
```
git clone https://github.com/waniyaa-11/thread_pool_project.git
cd thread_pool_project
```

## B. Make it work

6. Build:
   ```
   make
   ```
   Creates `tests`, `demo` and `bench`. "Nothing to be done" means they are already built.
7. Tests:
   ```
   ./tests
   ```
   Last line must be **30 checks, 30 passed, 0 failed**.
8. Live demo:
   ```
   ./demo 3 10 4
   ```
   3 workers, 10 tasks, queue of 4. Point out the workers W1–W3, the line
   "had to wait: queue was full", and the total **664579** (primes below 10 million).
9. Speedup table (~30 s):
   ```
   ./bench -r 1
   ```
   Compare the pool and OpenMP speedups with the **Amdahl** column.
10. Extra experiments (~4 min in total):
    ```
    ./bench serial
    ./bench granularity
    ./bench schedule
    ```
11. Graphs:
    ```
    python3 scripts/plot_results.py
    xdg-open results/speedup.png
    ```

## C. Change something (examiners often ask)

```
./demo 5 20 2        # 5 workers, 20 tasks, queue of 2
./demo 1 5 0         # 1 worker, unlimited queue: tasks run one by one
./bench -t 2 -s 25   # only 2 threads, 25% serial code
```

Edit code: `nano src/demo.c` (Ctrl+W search, Ctrl+O save, Ctrl+X exit), then
`make` and run again. Or open it in a window: `mousepad src/threadpool.c &`.

| What | Where |
|---|---|
| Worker loop | `worker_main()` in `src/threadpool.c` |
| Submit / wait / destroy | `tp_submit()`, `tp_wait()`, `tp_destroy()` in `src/threadpool.c` |
| OpenMP version | `run_omp()` in `src/bench.c` |
| Prime counting, serial chain | `src/workload.c` |

## D. Report (Overleaf)

- overleaf.com → project **thread_pool_project_Report** → edit on the left →
  **Recompile** → download icon above the PDF.
- The same LaTeX file is in `docs/report/main.tex`.

## E. Slides (PowerPoint)

- Open `docs/slides/thread_pool_project_Slides.pptx`.
- **View → Notes**: who speaks, how long, what to say. **Alt+F5**: Presenter View.
- Slide 8 (Live demo): **Alt+Tab** to VMware, run steps 7–9, Alt+Tab back.

## F. Presentation-day checklist

- Kali started, terminal open in `~/thread_pool_project`, `make` done
- PowerPoint open
- Screen recording of steps 7–9 ready as a backup
- Uploaded: slides, report PDF, code zip (`docs/submission/thread_pool_project_Code.zip`)

## G. Working together on GitHub

```
git pull                      # get the other person's changes first
git add -A
git commit -m "what you changed"
git push                      # if rejected: git pull, then git push again
```

## If something goes wrong

| Problem | Fix |
|---|---|
| `cd: no such file or directory` | `ls ~` and check the folder name |
| `make: command not found` | `sudo apt install build-essential` |
| Want a fresh build | `make clean && make` |
| Benchmark numbers differ a little each run | Normal, especially in a VM |
