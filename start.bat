@echo off
cd /d "%~dp0"
title Bonebreak Arena
where node >nul 2>nul || (echo Please install Node.js from https://nodejs.org and try again. & pause & exit /b 1)
if not exist node_modules\three (echo Getting the game ready, this happens only once... & call npm install || (pause & exit /b 1))
start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node server.js
pause
