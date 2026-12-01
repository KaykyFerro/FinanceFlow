$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$assetDirectory = Join-Path $PSScriptRoot "..\frontend\assets"
New-Item -ItemType Directory -Path $assetDirectory -Force | Out-Null

function Fill-RoundedRectangle($Graphics, $Brush, [single] $X, [single] $Y, [single] $Width, [single] $Height, [single] $Radius) {
  $diameter = $Radius * 2
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $path.AddArc($X, $Y, $diameter, $diameter, 180, 90)
  $path.AddArc(($X + $Width - $diameter), $Y, $diameter, $diameter, 270, 90)
  $path.AddArc(($X + $Width - $diameter), ($Y + $Height - $diameter), $diameter, $diameter, 0, 90)
  $path.AddArc($X, ($Y + $Height - $diameter), $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  $Graphics.FillPath($Brush, $path)
  $path.Dispose()
}

function New-FinanceFlowBitmap([int] $Size) {
  $bitmap = [System.Drawing.Bitmap]::new($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.Clear([System.Drawing.Color]::FromArgb(17, 25, 22))
  $background = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(17, 25, 22))
  $mark = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(0, 207, 165))
  $highlight = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(95, 255, 226))
  Fill-RoundedRectangle $graphics $background 0 0 $Size $Size ([single]($Size * 0.22))
  $graphics.FillRectangle($mark, [single]($Size * 0.266), [single]($Size * 0.219), [single]($Size * 0.480), [single]($Size * 0.141))
  $graphics.FillRectangle($mark, [single]($Size * 0.266), [single]($Size * 0.360), [single]($Size * 0.420), [single]($Size * 0.137))
  $graphics.FillRectangle($mark, [single]($Size * 0.266), [single]($Size * 0.219), [single]($Size * 0.168), [single]($Size * 0.603))
  $graphics.FillRectangle($highlight, [single]($Size * 0.266), [single]($Size * 0.219), [single]($Size * 0.059), [single]($Size * 0.603))
  $highlight.Dispose()
  $mark.Dispose()
  $background.Dispose()
  $graphics.Dispose()
  return $bitmap
}

foreach ($size in @(192, 512)) {
  $bitmap = New-FinanceFlowBitmap $size
  $bitmap.Save((Join-Path $assetDirectory "app-icon-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $bitmap.Dispose()
}

$iconSizes = @(256, 128, 64, 48, 32, 16)
$iconImages = [System.Collections.Generic.List[byte[]]]::new()
foreach ($size in $iconSizes) {
  $bitmap = New-FinanceFlowBitmap $size
  $imageStream = [System.IO.MemoryStream]::new()
  try {
    $bitmap.Save($imageStream, [System.Drawing.Imaging.ImageFormat]::Png)
    $iconImages.Add([byte[]]$imageStream.ToArray())
  }
  finally {
    $imageStream.Dispose()
    $bitmap.Dispose()
  }
}

# Store multiple PNG resolutions in the ICO container so Windows installers
# and desktop shortcuts can select the appropriate size, including 256x256.
$iconPath = Join-Path $assetDirectory "financeflow-icon.ico"
$iconStream = [System.IO.File]::Create($iconPath)
$writer = [System.IO.BinaryWriter]::new($iconStream)
try {
  $writer.Write([uint16]0)
  $writer.Write([uint16]1)
  $writer.Write([uint16]$iconSizes.Count)

  $imageOffset = 6 + (16 * $iconSizes.Count)
  for ($index = 0; $index -lt $iconSizes.Count; $index++) {
    $size = $iconSizes[$index]
    $image = $iconImages[$index]
    $dimension = if ($size -eq 256) { [byte]0 } else { [byte]$size }
    $writer.Write($dimension)
    $writer.Write($dimension)
    $writer.Write([byte]0)
    $writer.Write([byte]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]32)
    $writer.Write([uint32]$image.Length)
    $writer.Write([uint32]$imageOffset)
    $imageOffset += $image.Length
  }

  foreach ($image in $iconImages) {
    $writer.Write([byte[]]$image)
  }
}
finally {
  $writer.Dispose()
  $iconStream.Dispose()
}
