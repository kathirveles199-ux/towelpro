@echo off
rem Keeps HTTPS running. Started at boot by the task "TowelPro HTTPS".
:again
C:\TowelPro\caddy\caddy.exe run --config C:\TowelPro\config\Caddyfile --adapter caddyfile >> C:\TowelPro\logs\caddy.log 2>&1
ping -n 6 127.0.0.1 > nul
goto again
