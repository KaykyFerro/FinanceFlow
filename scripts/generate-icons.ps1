$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class FinanceFlowNativeIcon {
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool DestroyIcon(IntPtr handle);
}
'@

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

$iconBitmap = New-FinanceFlowBitmap 32
$handle = $iconBitmap.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($handle)
$iconStream = [System.IO.File]::Create((Join-Path $assetDirectory "financeflow-icon.ico"))
try { $icon.Save($iconStream) }
finally {
  $iconStream.Dispose()
  $icon.Dispose()
  [FinanceFlowNativeIcon]::DestroyIcon($handle) | Out-Null
  $iconBitmap.Dispose()
}
