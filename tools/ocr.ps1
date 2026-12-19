# Распознавание текста учебника (Windows OCR, русский язык).
# Использование: powershell -NoProfile -ExecutionPolicy Bypass -File ocr.ps1 -InDir <папка с PNG-страницами> -OutFile <итоговый txt>
# Страницы обрабатываются по порядку имён; результат дописывается после каждой страницы (потери нет при прерывании).
param(
  [Parameter(Mandatory = $true)][string]$InDir,
  [Parameter(Mandatory = $true)][string]$OutFile,
  [string]$Lang = "ru",
  [int]$Start = 1,
  [int]$End = 0
)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq "IAsyncOperation``1"
  })[0]
function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}

[void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
[void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
[void][Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

$language = New-Object Windows.Globalization.Language $Lang
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language)
if ($null -eq $engine) { throw "OCR engine for language '$Lang' is not available" }

$files = Get-ChildItem -Path $InDir -Filter *.png | Sort-Object Name
if ($End -gt 0) { $files = $files[$Start..$End] } elseif ($Start -gt 1) { $files = $files[$Start..($files.Count - 1)] }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$sw = New-Object System.IO.StreamWriter($OutFile, $true, $utf8)
$n = 0
$clock = [System.Diagnostics.Stopwatch]::StartNew()
foreach ($f in $files) {
  $n++
  try {
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($f.FullName)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $lines = New-Object System.Collections.Generic.List[string]
    foreach ($line in $result.Lines) {
      $words = @($line.Words | ForEach-Object { $_.Text })
      if ($words.Count -gt 0) { $lines.Add(($words -join " ")) }
    }
    $pageNo = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    $sw.WriteLine("")
    $sw.WriteLine("=== PAGE " + $pageNo + " ===")
    $sw.WriteLine(($lines -join "`r`n"))
    $stream.Dispose()
  } catch {
    $sw.WriteLine("=== PAGE " + $f.Name + " OCR-ERROR: " + $_.Exception.Message + " ===")
  }
  $sw.Flush()
  if ($n % 20 -eq 0) { Write-Output ("pages: " + $n + " / " + $files.Count + "; elapsed s: " + [int]$clock.Elapsed.TotalSeconds) }
}
$sw.Close()
Write-Output ("DONE pages: " + $n + "; elapsed s: " + [int]$clock.Elapsed.TotalSeconds)
