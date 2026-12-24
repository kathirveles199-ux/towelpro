# One backup of the database into C:\TowelPro\backups (task "TowelPro Backup", daily). Keeps 30 days.
# For a second copy on another drive, put its folder (for example E:\TowelProBackups) in
# C:\TowelPro\config\backup-copy.txt.
. "$PSScriptRoot\common.ps1"
$pg = Find-PgBin
$db = Read-Database
$file = "$Root\backups\towelpro-$(Get-Date -Format 'yyyy-MM-dd-HHmm').dump"
try {
  $env:PGPASSWORD = $db.password
  & "$pg\pg_dump.exe" -h $db.host -p $db.port -U $db.user -Fc -f $file $db.name
  Check 'Backup'
  Get-ChildItem "$Root\backups\towelpro-*.dump" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } | Remove-Item
  $copyFile = "$Root\config\backup-copy.txt"
  if (Test-Path $copyFile) { Copy-Item $file (Get-Content $copyFile -TotalCount 1).Trim() -Force }
  Add-Content "$Root\logs\backup.log" "$(Get-Date -Format s) OK $file"
  Write-Host "Backup saved: $file"
} catch {
  Add-Content "$Root\logs\backup.log" "$(Get-Date -Format s) FAILED $($_.Exception.Message)"
  throw
} finally { $env:PGPASSWORD = $null }
