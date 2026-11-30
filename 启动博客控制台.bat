@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动 千里山中 本地博客控制台 + 实时预览...
start "" "http://127.0.0.1:4322"
node studio/server.mjs --with-dev
pause
