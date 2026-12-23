@echo off
cd /d "%~dp0"
echo Starting Senrizan Blog Studio and live preview...
node studio/server.mjs --with-dev --open
pause
