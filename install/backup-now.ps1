# What the desktop icon "TOWEL PRO Backup" runs: one backup, then a message saying whether it worked.
Add-Type -AssemblyName System.Windows.Forms
$box = [System.Windows.Forms.MessageBox]
try {
  & "$PSScriptRoot\backup.ps1"
  $last = Get-ChildItem 'C:\TowelPro\backups\towelpro-*.dump' | Sort-Object LastWriteTime | Select-Object -Last 1
  $text = "Backup saved.`n`n$($last.Name)`n$([Math]::Ceiling($last.Length / 1KB)) KB, $($last.LastWriteTime.ToString('dd MMM yyyy, h:mm tt'))"
  $copy = 'C:\TowelPro\config\backup-copy.txt'
  if (Test-Path $copy) { $text += "`n`nSecond copy: $((Get-Content $copy -TotalCount 1).Trim())" }
  else { $text += "`n`nThis copy is only on this PC. Ask your support person to set up a second drive." }
  [void]$box::Show($text, 'TOWEL PRO', 'OK', 'Information')
} catch {
  [void]$box::Show("The backup did NOT work.`n`n$($_.Exception.Message)`n`nPlease tell your support person.", 'TOWEL PRO', 'OK', 'Error')
  exit 1
}
