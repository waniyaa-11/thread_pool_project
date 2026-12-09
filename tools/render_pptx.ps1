param([string]$pptx, [string]$outDir)
New-Item -ItemType Directory -Force $outDir | Out-Null
Get-ChildItem $outDir -Filter *.PNG -ErrorAction SilentlyContinue | Remove-Item -Force
$app = New-Object -ComObject PowerPoint.Application
try {
  $p = $app.Presentations.Open($pptx, -1, 0, 0)   # ReadOnly, not Untitled, no window
  "slides=" + $p.Slides.Count
  $p.Export($outDir, "PNG", 1600, 900)
  $p.Close()
} finally {
  $app.Quit()
  [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($app)
}
