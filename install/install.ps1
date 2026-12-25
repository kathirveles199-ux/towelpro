# First install on the factory PC. Run once, as Administrator:
#   powershell -ExecutionPolicy Bypass -File C:\TowelPro\app\install\install.ps1
# Before running: Node.js 26 LTS, PostgreSQL and C:\TowelPro\caddy\caddy.exe (see docs/install.md).
. "$PSScriptRoot\common.ps1"
Require-Admin

if ((Split-Path $PSScriptRoot -Parent) -ne $App) { throw "The app must be in $App. See docs/install.md." }
if (Test-Path $Config) { throw "Already installed: $Config exists. Use update.ps1 for a new version." }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is not installed.' }
if ((node -v) -notmatch '^v(22|24|26)\.') { throw "Node.js 26 LTS is needed (22 and 24 also work); this PC has $(node -v)." }
if (-not (Test-Path "$Root\caddy\caddy.exe")) { throw "Put caddy.exe in $Root\caddy first." }
$pg = Find-PgBin

Write-Host "`nThis PC's network addresses:"
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } |
  Format-Table IPAddress, PrefixLength, InterfaceAlias -AutoSize | Out-Host
$ip = (Read-Host 'Address of this PC on the factory Wi-Fi (reserve it in the router so it never changes)').Trim()
$addr = Get-NetIPAddress -AddressFamily IPv4 -IPAddress $ip -ErrorAction SilentlyContinue
if (-not $addr) { throw "This PC does not have the address $ip." }
$bytes = [Net.IPAddress]::Parse($ip).GetAddressBytes()
$bits = $addr.PrefixLength
$net = for ($i = 0; $i -lt 4; $i++) { $keep = [Math]::Min(8, [Math]::Max(0, $bits - 8 * $i)); $bytes[$i] -band ((0xFF -shl (8 - $keep)) -band 0xFF) }
$subnet = "$($net -join '.')/$bits"

$superPw = Read-Secret 'Password of the PostgreSQL "postgres" user (chosen when PostgreSQL was installed)'
$ownerPw = New-Password
$appPw = New-Password

Write-Host "`nCreating the database..."
$env:PGPASSWORD = $superPw
$exists = & "$pg\psql.exe" -h 127.0.0.1 -U postgres -d postgres -tAc "select 1 from pg_database where datname = 'towelpro' union select 1 from pg_roles where rolname in ('towelpro_owner', 'towelpro_app')"
Check 'Connecting to PostgreSQL'
if ($exists) { throw 'A towelpro database or user already exists. Nothing was changed.' }
@"
create role towelpro_owner login password '$ownerPw';
create role towelpro_app login password '$appPw';
create database towelpro owner towelpro_owner encoding 'UTF8' template template0;
revoke connect on database towelpro from public;
grant connect on database towelpro to towelpro_app;
"@ | & "$pg\psql.exe" -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -q
Check 'Creating the database'
# PostgreSQL 15 and later: the owner of the database creates its tables.
& "$pg\psql.exe" -h 127.0.0.1 -U postgres -d towelpro -v ON_ERROR_STOP=1 -qc 'alter schema public owner to towelpro_owner'
Check 'Preparing the database'
$env:PGPASSWORD = $null

New-Item -ItemType Directory -Force "$Root\config", "$Root\logs", "$Root\backups", "$Root\public", "$Root\caddy-data" | Out-Null
# Only administrators may change anything here: scripts in this folder run with system rights.
icacls $Root /inheritance:r /grant '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' '*S-1-5-19:(OI)(CI)RX' | Out-Null; Check 'Protecting the folder'
# Backups hold pay figures and scrambled PINs: administrators only.
icacls "$Root\backups" /inheritance:r /grant '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' | Out-Null; Check 'Protecting the backups'

Write-Host 'Installing the app (needs internet)...'
Push-Location $App
npm ci; Check 'npm ci'
npm run build:factory; Check 'Building the screens'

# Tables are created by the owner, then the server's own user gets only what it needs.
$env:DATABASE_URL = "postgres://towelpro_owner:$ownerPw@127.0.0.1:5432/towelpro"
npm run server:migrate; Check 'Creating the tables'
$env:DATABASE_URL = $null
$env:PGPASSWORD = $ownerPw
& "$pg\psql.exe" -h 127.0.0.1 -U towelpro_owner -d towelpro -v ON_ERROR_STOP=1 -q -f "$App\install\grants.sql"
Check 'Setting database rights'
$env:PGPASSWORD = $null

$settings = @"
DATABASE_URL=postgres://towelpro_app:$appPw@127.0.0.1:5432/towelpro
HOST=127.0.0.1
PORT=3000
TRUST_PROXY=127.0.0.1
SECURE_COOKIES=true
FACTORY_NETWORKS=127.0.0.1/32,::1/128,$subnet
VPN_NETWORKS=
SESSION_HOURS=16
APP_DIR=C:\TowelPro\app\dist
"@
[IO.File]::WriteAllText($Config, $settings)
# Only administrators and the account the server runs as may read the password.
icacls "$Root\config" /inheritance:r /grant '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-19:(OI)(CI)R' | Out-Null; Check 'Protecting the settings'
icacls "$Root\logs" /grant '*S-1-5-19:(OI)(CI)M' | Out-Null; Check 'Log folder'
icacls "$Root\caddy-data" /inheritance:r /grant '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-19:(OI)(CI)M' | Out-Null; Check 'Certificate folder'

$caddy = (Get-Content "$App\install\Caddyfile.template" -Raw).Replace('__IP__', $ip).Replace('__ROOT__', 'C:/TowelPro')
[IO.File]::WriteAllText("$Root\config\Caddyfile", $caddy)

Write-Host 'Creating the admin account. The admin types their own PIN now.'
$env:TOWELPRO_CONFIG = $Config
npm run server:create-admin; Check 'Creating the admin'
Pop-Location

Write-Host 'Setting up start-on-boot, firewall, power and the daily backup...'
$service = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\LOCALSERVICE' -LogonType ServiceAccount
$forever = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
foreach ($t in @(@('TowelPro Server', 'run-server.cmd'), @('TowelPro HTTPS', 'run-caddy.cmd'))) {
  $action = New-ScheduledTaskAction -Execute "$App\install\$($t[1])"
  Register-ScheduledTask -TaskName $t[0] -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) -Principal $service -Settings $forever -Force | Out-Null
  Start-ScheduledTask -TaskName $t[0]
}
$backup = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File $App\install\backup.ps1"
$system = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\SYSTEM' -LogonType ServiceAccount
$late = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'TowelPro Backup' -Action $backup -Trigger (New-ScheduledTaskTrigger -Daily -At '10:45PM') -Principal $system -Settings $late -Force | Out-Null

if (-not (Get-NetFirewallRule -DisplayName 'TowelPro HTTPS' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'TowelPro HTTPS' -Direction Inbound -Protocol TCP -LocalPort 80, 443 -RemoteAddress LocalSubnet -Action Allow | Out-Null
}
& "$PSScriptRoot\backup-icon.ps1"
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0

# The certificate phones must trust appears once Caddy has started.
$crt = "$Root\caddy-data\pki\authorities\local\root.crt"
for ($i = 0; $i -lt 30 -and -not (Test-Path $crt); $i++) { Start-Sleep -Seconds 1 }
if (Test-Path $crt) {
  Copy-Item $crt "$Root\public\towelpro.crt" -Force
  Import-Certificate -FilePath $crt -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
} else { Write-Warning "No certificate yet. Look in $Root\logs\caddy.log, then see docs/install.md." }

Write-Host "`n==== Write these two in the client's password manager NOW. They are not shown again. ====" -ForegroundColor Yellow
Write-Host "Database owner (towelpro_owner), needed for every update: $ownerPw"
Write-Host "Database app user (towelpro_app), also in $Config : $appPw"
Write-Host "`nOpen https://$ip on this PC and sign in. Phones: see docs/install.md."
