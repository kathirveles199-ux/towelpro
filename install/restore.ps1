# Puts a backup into a NEW database, leaving the present one untouched. Run as Administrator:
#   restore.ps1 -File C:\TowelPro\backups\towelpro-2026-12-28-2245.dump
# Then, to use it, change the database name at the end of DATABASE_URL and restart the PC.
param([Parameter(Mandatory = $true)][string]$File)
. "$PSScriptRoot\common.ps1"
Require-Admin
if (-not (Test-Path $File)) { throw "No such file: $File" }
$pg = Find-PgBin
$name = "towelpro_restored_$(Get-Date -Format 'yyyyMMdd_HHmm')"
$env:PGPASSWORD = Read-Secret 'Password of the PostgreSQL "postgres" user'
try {
  & "$pg\psql.exe" -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -qc "create database $name owner towelpro_owner encoding 'UTF8' template template0"
  Check 'Creating the database'
  & "$pg\psql.exe" -h 127.0.0.1 -U postgres -d $name -v ON_ERROR_STOP=1 -qc "alter schema public owner to towelpro_owner; revoke connect on database $name from public; grant connect on database $name to towelpro_app"
  Check 'Preparing the database'
  & "$pg\pg_restore.exe" -h 127.0.0.1 -U postgres -d $name --no-owner --role=towelpro_owner --exit-on-error $File
  Check 'Restoring'
  & "$pg\psql.exe" -h 127.0.0.1 -U postgres -d $name -v ON_ERROR_STOP=1 -q -f "$App\install\grants.sql"
  Check 'Database rights'
} finally { $env:PGPASSWORD = $null }
Write-Host "Restored into $name. The app still uses the old database until DATABASE_URL in $Config is changed."
