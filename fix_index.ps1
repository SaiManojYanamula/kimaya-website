$file = 'D:\Fronx\kimaya\index.html'
$lines = Get-Content $file -Encoding UTF8
# Keep lines 1-217 (index 0-216) and lines 258 onward (index 257+)
$kept = $lines[0..216] + $lines[257..($lines.Length - 1)]
Set-Content $file -Value $kept -Encoding UTF8
Write-Host "Done. Total lines: $($kept.Length)"
