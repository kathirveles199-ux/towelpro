# Opens TOWEL PRO at the client's own domain, so phones need no certificate installed. Run after install.ps1,
# as Administrator, with the domain's DNS already on Cloudflare (docs/install.md, "Use the domain"):
#   powershell -ExecutionPolicy Bypass -File C:\TowelPro\app\install\domain.ps1
# The PC's own address keeps working as before. Can be run again, for example with a new token.
. "$PSScriptRoot\common.ps1"
Require-Admin
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 # Windows PowerShell 5.1 may start with older ones

$caddyfile = "$Root\config\Caddyfile"
$exe = "$Root\caddy\caddy.exe"
if (-not (Test-Path $caddyfile)) { throw 'Run install.ps1 first.' }
if ((Get-Content $caddyfile -Raw) -notmatch 'https://(\d+\.\d+\.\d+\.\d+)\s') { throw "No PC address found in $caddyfile." }
$ip = $Matches[1]

$name = (Read-Host 'Address for the app, for example app.towelpro.co.in').Trim().ToLower()
if ($name -notmatch '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$') { throw "Not a web address: $name (type it without https://)." }

$found = @(Resolve-DnsName $name -Type A -Server 1.1.1.1 -DnsOnly -ErrorAction SilentlyContinue | Where-Object { $_.Type -eq 'A' } | ForEach-Object { $_.IPAddress })
if ($found -notcontains $ip) { throw "$name must point to $ip in Cloudflare (record type A, 'DNS only'). It now points to: $(if ($found) { $found -join ', ' } else { 'nothing' }). Nothing was changed." }

$token = (Read-Secret 'Cloudflare API token (Edit zone DNS, this domain only)').Trim()
if ($token -notmatch '^[A-Za-z0-9_-]{30,}$') { throw 'That does not look like a Cloudflare API token. Nothing was changed.' }

# Caddy needs its Cloudflare add-on: the same program, downloaded from caddyserver.com with the add-on built in.
$new = $null
if (-not ((& $exe list-modules) -match '^dns\.providers\.cloudflare')) {
  Write-Host 'Downloading Caddy with the Cloudflare add-on...'
  $ProgressPreference = 'SilentlyContinue'
  $new = "$Root\caddy\caddy-new.exe"
  Invoke-WebRequest -UseBasicParsing -Uri 'https://caddyserver.com/api/download?os=windows&arch=amd64&p=github.com%2Fcaddy-dns%2Fcloudflare' -OutFile $new
  if (-not ((& $new list-modules) -match '^dns\.providers\.cloudflare')) { Remove-Item $new; throw 'The download does not have the Cloudflare add-on. Nothing was changed.' }
}

# The settings are written aside and checked before the running ones are replaced. The folder is readable
# only by administrators and the account Caddy runs as (install.ps1).
$base = (Get-Content "$App\install\Caddyfile.template" -Raw).Replace('__IP__', $ip).Replace('__ROOT__', 'C:/TowelPro')
$site = (Get-Content "$App\install\Caddyfile.domain" -Raw).Replace('__NAME__', $name)
[IO.File]::WriteAllText("$caddyfile.new", "$base`n$site")
$env:CF_API_TOKEN = $token
$checker = if ($new) { $new } else { $exe }
& $checker validate --config "$caddyfile.new" --adapter caddyfile
$ok = $LASTEXITCODE -eq 0
$env:CF_API_TOKEN = $null
if (-not $ok) { Remove-Item "$caddyfile.new"; if ($new) { Remove-Item $new }; throw 'The new HTTPS settings were refused (see above). Nothing was changed.' }

Stop-ScheduledTask -TaskName 'TowelPro HTTPS'
Get-Process caddy -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | Stop-Process -Force
Start-Sleep -Seconds 2
try {
  if ($new) { Move-Item $exe "$Root\caddy\caddy-old.exe" -Force; Move-Item $new $exe }
  Copy-Item $caddyfile "$caddyfile.old" -Force
  Move-Item "$caddyfile.new" $caddyfile -Force
  [IO.File]::WriteAllText("$Root\config\caddy.env", "CF_API_TOKEN=$token`n")
} finally { Start-ScheduledTask -TaskName 'TowelPro HTTPS' }

Write-Host 'Getting the certificate (up to 3 minutes)...'
$done = $false
for ($i = 0; $i -lt 36 -and -not $done; $i++) {
  Start-Sleep -Seconds 5
  try { $done = (Invoke-RestMethod "https://$name/api/health" -TimeoutSec 5).ok } catch { $problem = $_.Exception.Message }
}
if ($done) { Write-Host "Ready: https://$name  Now open it on a phone on the factory Wi-Fi." }
else { Write-Warning "https://$name does not open on this PC yet: $problem`nIf the name is not found, the router is blocking it. Otherwise look in $Root\logs\caddy.log. See docs/install.md. https://$ip still works." }
