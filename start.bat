@echo off
cd /d "%~dp0"
set "NODE_EXE=node"
where node >nul 2>nul || set "NODE_EXE=C:\Program Files\nodejs\node.exe"
if not exist "node_modules" (
  echo Installing dependencies...
  call npm install >nul 2>nul || call "C:\Program Files\nodejs\npm.cmd" install
)
echo Starting Friend Group Arena...
"%NODE_EXE%" server.js
pause
