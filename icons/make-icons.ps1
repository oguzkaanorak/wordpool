# icon.svg ile aynı tasarımda PNG ikonlar üretir (Windows PowerShell).
# Çalıştırma: powershell -ExecutionPolicy Bypass -File icons\make-icons.ps1
Add-Type -AssemblyName System.Drawing

function New-Icon([int]$size, [string]$path) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::White)  # tam beyaz zemin (telefon köşeleri kendisi yuvarlar)
  $s = $size / 512.0
  # W, Android'in yuvarlak kırpma (maskable) güvenli alanı içinde kalır
  $pts = @(@(132,173), @(194,355), @(256,215), @(318,355), @(380,173))

  foreach ($layer in @(@{ c = '#46a302'; dy = 15 }, @{ c = '#58cc02'; dy = 0 })) {
    $pen = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml($layer.c)), (58 * $s)
    $pen.LineJoin = 'Round'; $pen.StartCap = 'Round'; $pen.EndCap = 'Round'
    $points = $pts | ForEach-Object { New-Object System.Drawing.PointF ($_[0] * $s), (($_[1] + $layer.dy) * $s) }
    $g.DrawLines($pen, [System.Drawing.PointF[]]$points)
    $pen.Dispose()
  }
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
New-Icon 512 (Join-Path $dir 'icon-512.png')
New-Icon 192 (Join-Path $dir 'icon-192.png')
New-Icon 180 (Join-Path $dir 'apple-touch-icon.png')
