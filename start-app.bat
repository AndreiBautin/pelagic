@echo off
setlocal EnableDelayedExpansion
title PELAGIC Launcher
set "PELAGIC_ROOT=%~dp0"
where node >nul 2>&1 || goto :missing
where npm >nul 2>&1 || goto :missing
powershell -NoProfile -Command "if (Get-NetTCPConnection -State Listen -LocalPort 4392 -ErrorAction SilentlyContinue) { exit 1 }"
if errorlevel 1 (
  echo Port 4392 is already in use. Stop its server first.
  goto :fail
)
cd /d "%PELAGIC_ROOT%"
if not exist "node_modules" (
  call npm ci
  if errorlevel 1 goto :fail
)
powershell -NoProfile -Command "Start-Process -WindowStyle Hidden -FilePath cmd.exe -ArgumentList '/c npm run dev' -WorkingDirectory '%PELAGIC_ROOT%'"
set /a PELAGIC_WAIT=0
:wait
powershell -NoProfile -Command "try { $u = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:4392/; $h = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:4392/api/health; if ($u.StatusCode -eq 200 -and $h.StatusCode -eq 200 -and $h.Content.Contains('pelagic-swim')) { exit 0 } } catch {}; exit 1"
if not errorlevel 1 goto :ready
set /a PELAGIC_WAIT+=1
if !PELAGIC_WAIT! geq 30 (
  echo Server did not answer on port 4392. Run npm run dev to inspect its logs.
  goto :fail
)
ping -n 2 127.0.0.1 >nul
goto :wait
:ready
if /I "%~1"=="--no-open" exit /b 0
start "" "http://127.0.0.1:4392"
exit /b 0
:missing
echo Install Node.js 22 or newer from https://nodejs.org
:fail
pause
exit /b 1
