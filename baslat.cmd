@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules call npm ci
start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node server.mjs
pause
