@echo off
cd /d "%~dp0"
echo Starting Senrizan Blog Studio and live preview...
start "" "http://127.0.0.1:4322"
node studio/server.mjs --with-dev
pause
