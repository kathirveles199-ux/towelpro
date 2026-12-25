# A new version: takes a backup, fetches it, rebuilds, updates the tables and restarts. Run as Administrator.
. "$PSScriptRoot\common.ps1"
Require-Admin
$pg = Find-PgBin
$ownerPw = Read-Secret "Password of towelpro_owner (from the client's password manager)"
$db = Read-Database

& "$PSScriptRoot\backup.ps1"
Stop-ScheduledTask -TaskName 'TowelPro Server'
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like '*server\index.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Push-Location $App
try {
  git pull --ff-only; Check 'Fetching the new version'
  npm ci; Check 'npm ci'
  npm run build:factory; Check 'Building the screens'
  $env:DATABASE_URL = "postgres://towelpro_owner:$ownerPw@$($db.host):$($db.port)/$($db.name)"
  npm run server:migrate; Check 'Updating the tables'
  $env:DATABASE_URL = $null
  $env:PGPASSWORD = $ownerPw
  & "$pg\psql.exe" -h $db.host -p $db.port -U towelpro_owner -d $db.name -v ON_ERROR_STOP=1 -q -f "$App\install\grants.sql"
  Check 'Setting database rights'
} finally {
  $env:DATABASE_URL = $null
  $env:PGPASSWORD = $null
  Pop-Location
  Start-ScheduledTask -TaskName 'TowelPro Server'
}
& "$App\install\backup-icon.ps1"
Write-Host 'Updated. Refresh the screens (Ctrl+F5 on a PC).'
