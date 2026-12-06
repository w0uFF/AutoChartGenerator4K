@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (
  echo Install Node.js 22 or later, then run this launcher again.
  pause
  exit /b 1
)
echo This publishes the separate group test on beta.wuffbeat.org, not wuffbeat.org.
echo Continue only from the beta/four-player checkout.
choice /C YN /M "Publish the private test"
if errorlevel 2 exit /b 0
node deploy-beta.mjs
pause
