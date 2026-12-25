@echo off
rem Keeps HTTPS running. Started at boot by the task "TowelPro HTTPS".
:again
set TOKENFILE=
if exist C:\TowelPro\config\caddy.env set TOKENFILE=--envfile C:\TowelPro\config\caddy.env
C:\TowelPro\caddy\caddy.exe run --config C:\TowelPro\config\Caddyfile --adapter caddyfile %TOKENFILE% >> C:\TowelPro\logs\caddy.log 2>&1
ping -n 6 127.0.0.1 > nul
goto again
