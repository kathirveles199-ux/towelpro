# What the desktop icon "TOWEL PRO Backup" runs: takes a backup, asks for a pen drive, copies every backup on
# this PC to it and checks each copy, then offers to clear old backup files from this PC.
# Only backup files are ever removed, never factory records, and only those whose copy on the drive was checked.
Add-Type -AssemblyName System.Windows.Forms
$ErrorActionPreference = 'Stop'
$folder = 'C:\TowelPro\backups'
$keep = 7
$title = 'TOWEL PRO Backup'
function Ask($text, $buttons, $icon) { return [string][System.Windows.Forms.MessageBox]::Show($text, $title, $buttons, $icon) }

# Pen drives plugged in now. An empty card reader has no size.
function Find-Drives { return @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType = 2' | Where-Object { $_.Size -gt 0 }) }

function Same($a, $b) { return (Test-Path $b) -and ((Get-FileHash $a).Hash -eq (Get-FileHash $b).Hash) }

try {
  & "$PSScriptRoot\backup.ps1"
} catch {
  [void](Ask "The backup did NOT work.`n`n$($_.Exception.Message)`n`nPlease tell your support person." 'OK' 'Error')
  exit 1
}

$onPc = "The backup is saved on this PC only. If this PC fails, it is lost."
try {
  $drive = $null
  while (-not $drive) {
    $found = Find-Drives
    foreach ($d in $found) {
      if ((Ask "Copy the backups to this pen drive?`n`n$($d.DeviceID) $($d.VolumeName)  ($([Math]::Round($d.FreeSpace / 1GB, 1)) GB free)" 'YesNo' 'Question') -eq 'Yes') { $drive = $d.DeviceID; break }
    }
    if (-not $drive) {
      if ((Ask "Backup saved on this PC.`n`nNow plug in the pen drive, wait a few seconds and click Retry.`nClick Cancel to finish without a pen drive." 'RetryCancel' 'Information') -ne 'Retry') {
        [void](Ask $onPc 'OK' 'Warning')
        exit 0
      }
    }
  }

  $target = "$drive\TowelProBackups"
  New-Item -ItemType Directory -Force $target | Out-Null
  $files = @(Get-ChildItem "$folder\towelpro-*.dump" | Sort-Object LastWriteTime -Descending)
  foreach ($f in $files) {
    $to = Join-Path $target $f.Name
    if (-not (Same $f.FullName $to)) {
      Copy-Item $f.FullName $to -Force
      if (-not (Same $f.FullName $to)) { throw "The copy of $($f.Name) does not match. The pen drive may be faulty." }
    }
  }

  $done = "Backup saved on this PC and on the pen drive ($target). $($files.Count) backup file(s) checked."
  $old = @($files | Select-Object -Skip $keep)
  if ($old.Count -gt 0) {
    if ((Ask "$done`n`nClear $($old.Count) older backup file(s) from this PC? They stay on the pen drive, and the newest $keep stay here.`nFactory records are not touched." 'YesNo' 'Question') -eq 'Yes') {
      $gone = 0
      foreach ($f in $old) { try { Remove-Item $f.FullName; $gone++ } catch { } }
      $done += "`n$gone of $($old.Count) older backup file(s) cleared from this PC."
    }
  }
  [void](Ask "$done`n`nUse 'Safely Remove Hardware' before unplugging. Keep the pen drive locked away: it holds names and pay." 'OK' 'Information')
} catch {
  [void](Ask "The copy to the pen drive did NOT work.`n`n$($_.Exception.Message)`n`n$onPc" 'OK' 'Error')
  exit 1
}
