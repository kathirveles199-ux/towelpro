# Shared by the TOWEL PRO scripts. Windows PowerShell 5.1, run as Administrator.
$ErrorActionPreference = 'Stop'
$Root = 'C:\TowelPro'
$App = "$Root\app"
$Config = "$Root\config\.env"

function Require-Admin {
  $me = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Open PowerShell with "Run as administrator" and run this again.' }
}

function Find-PgBin {
  $dirs = Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory -ErrorAction SilentlyContinue | Sort-Object { [int]($_.Name -replace '\D', '') } -Descending
  foreach ($d in $dirs) { if (Test-Path "$($d.FullName)\bin\psql.exe") { return "$($d.FullName)\bin" } }
  throw 'PostgreSQL is not installed (no psql.exe under C:\Program Files\PostgreSQL).'
}

# Stops the script when a program fails (PowerShell does not do this by itself).
function Check($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (see the message above)." } }

function Read-Secret($prompt) {
  $s = Read-Host $prompt -AsSecureString
  return [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
}

function New-Password {
  $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  $bytes = New-Object byte[] 24
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

# DATABASE_URL from the settings file: postgres://user:password@host:port/database
function Read-Database {
  $line = Get-Content $Config | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
  if ($line -notmatch '^DATABASE_URL=postgres://([^:]+):([^@]+)@([^:/]+):(\d+)/(\S+)$') { throw "DATABASE_URL in $Config is not in the expected form." }
  return @{ user = $Matches[1]; password = $Matches[2]; host = $Matches[3]; port = $Matches[4]; name = $Matches[5] }
}
