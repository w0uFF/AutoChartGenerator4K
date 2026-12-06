@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (
  echo Install Node.js 22 or later, then run this launcher again.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:8789/?preview=multiplayer^&group-beta=1
node run-local.mjs
pause
