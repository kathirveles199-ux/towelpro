# Puts the "TOWEL PRO Backup" icon on the desktop. Run by install.ps1 and update.ps1; safe to run again.
. "$PSScriptRoot\common.ps1"
Require-Admin
$path = Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'TOWEL PRO Backup.lnk'
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
$link.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$link.Arguments = "-NoProfile -ExecutionPolicy Bypass -File $App\install\backup-now.ps1"
$link.WindowStyle = 7
$link.IconLocation = "$env:SystemRoot\System32\imageres.dll,27"
$link.Description = 'Save a backup of TOWEL PRO now'
$link.Save()
# Bit 0x20 of byte 21 is the shortcut's "Run as administrator" box: backups are readable by administrators only.
$bytes = [IO.File]::ReadAllBytes($path)
$bytes[21] = $bytes[21] -bor 0x20
[IO.File]::WriteAllBytes($path, $bytes)
Write-Host 'The icon "TOWEL PRO Backup" is on the desktop.'
