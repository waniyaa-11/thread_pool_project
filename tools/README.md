# Tools that generated the report, slides and figures

These scripts rebuild the documents in `docs/` from the measured data in
`results/`. You do **not** need them to build or run the C code.

| Script | What it makes | How to run |
|---|---|---|
| `build_slides.js` | `thread_pool_project_Slides.pptx` (12 slides, native charts, speaker notes) | `node tools/build_slides.js results docs/figures out.pptx` |
| `build_report.js` | `thread_pool_project_Report.docx` (Word version of the report) | `node tools/build_report.js results docs/figures out.docx` |
| `diagrams.py` | `docs/figures/architecture.png` and `amdahl_model.png` | `python3 tools/diagrams.py docs/figures` |
| `make_pdf.ps1` | PDF from the Word file, using Microsoft Word (Windows) | `powershell -File tools/make_pdf.ps1 <in.docx> <out.pdf>` (full paths) |
| `render_pptx.ps1` | One PNG per slide, using PowerPoint (Windows), for checking | `powershell -File tools/render_pptx.ps1 <deck.pptx> <out_dir>` (full paths) |
| `check_tex.py` | Checks `docs/report/main.tex` for unbalanced braces/environments and missing labels | `python3 tools/check_tex.py docs/report/main.tex` |

The graphs in `results/*.png` are drawn by `scripts/plot_results.py`.

**Requirements**

- Node.js with the `docx` and `pptxgenjs` packages: `npm install docx pptxgenjs`
- Python 3 with `matplotlib` for the diagrams
- Microsoft Word / PowerPoint only for the two `.ps1` helpers

The main report is `docs/report/main.tex`: a single self-contained LaTeX file
(all figures drawn with TikZ/pgfplots). Upload it to Overleaf, or compile it
with `pdflatex`, to get the final PDF.
