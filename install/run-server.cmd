@echo off
rem Keeps the TOWEL PRO server running. Started at boot by the task "TowelPro Server".
set TOWELPRO_CONFIG=C:\TowelPro\config\.env
cd /d C:\TowelPro\app
:again
echo ---- started %date% %time% >> C:\TowelPro\logs\server.log
node server\index.js >> C:\TowelPro\logs\server.log 2>&1
ping -n 6 127.0.0.1 > nul
goto again
