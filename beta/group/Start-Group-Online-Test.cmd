@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (
  echo Install Node.js 22 or later, then run this launcher again.
  pause
  exit /b 1
)
where cloudflared >nul 2>nul || (
  echo Install the Cloudflare tunnel client first:
  echo winget install --id Cloudflare.cloudflared --exact
  echo Then reopen this launcher.
  pause
  exit /b 1
)
node run-local.mjs --share
pause
