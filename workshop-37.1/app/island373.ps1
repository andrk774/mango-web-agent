param([Parameter(Mandatory=$true)][string]$StatusFile, [switch]$Check)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$form = New-Object Windows.Forms.Form
$form.Text = 'Mango 37.3'
$form.FormBorderStyle = 'None'
$form.BackColor = [Drawing.Color]::FromArgb(16,49,45)
$form.ForeColor = [Drawing.Color]::White
$form.Font = New-Object Drawing.Font('Segoe UI',10)
$form.TopMost = $true
$form.StartPosition = 'Manual'
$form.Width = 410
$form.Height = 42
$form.Left = [Math]::Max(0,([Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Width-$form.Width)/2)
$form.Top = 12
$shape = New-Object Drawing.Drawing2D.GraphicsPath
$shape.AddArc(0,0,42,42,90,180)
$shape.AddArc(368,0,42,42,270,180)
$shape.CloseFigure()
$form.Region = New-Object Drawing.Region($shape)
$label = New-Object Windows.Forms.Label
$label.Dock = 'Fill'
$label.TextAlign = 'MiddleCenter'
$label.Text = 'Mango   ·   Ожидание данных'
$label.AccessibleName = 'Состояние связи и очередь Mango'
$label.Add_MouseDown({param($sender,$e)
 if ($e.Button -eq 'Right') { $form.Close(); return }
 $script:grab = $e.Location
})
$label.Add_MouseMove({param($sender,$e)
 if ($e.Button -eq 'Left' -and $script:grab) {
    $form.Left += $e.X - $script:grab.X
    $form.Top += $e.Y - $script:grab.Y
 }
})
$label.Add_DoubleClick({$form.Close()})
$form.Controls.Add($label)
$timer = New-Object Windows.Forms.Timer
$timer.Interval = 1800
$read = {
 try {
   $f = Get-Item -LiteralPath $StatusFile
   $age = ([datetime]::UtcNow - $f.LastWriteTimeUtc).TotalSeconds
   if ($age -gt 120) { $form.Close(); return }
   if ($age -gt 12) { $label.Text = 'Mango   ·   Нет свежих данных'; return }
   $v = Get-Content -LiteralPath $StatusFile -Raw -Encoding UTF8 | ConvertFrom-Json
   $time = if ($v.last) { ([datetimeoffset]::Parse($v.last)).LocalDateTime.ToString('HH:mm') } else { '—' }
   $label.Text = "Mango   ·   На связи $($v.online)   ·   В очереди $($v.queued)   ·   ✓ $time"
 } catch { $label.Text = 'Mango   ·   Ожидание данных' }
}
$timer.Add_Tick($read)
try {
 if ($Check) {
   & $read
   if (!$label.Text.Contains('На связи')) { throw $label.Text }
   Write-Output $label.Text
 } else {
   $timer.Start()
   [Windows.Forms.Application]::Run($form)
 }
} finally { $timer.Dispose(); $form.Dispose(); $shape.Dispose() }
