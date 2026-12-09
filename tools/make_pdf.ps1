param([string]$docx, [string]$pdf)
$word = New-Object -ComObject Word.Application
$word.Visible = $false; $word.DisplayAlerts = 0
try {
  $d = $word.Documents.Open($docx, $false, $true)
  "pages=" + $d.ComputeStatistics(2)
  $d.ExportAsFixedFormat($pdf, 17)
  $d.Close(0)
} finally { $word.Quit(); [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) }
