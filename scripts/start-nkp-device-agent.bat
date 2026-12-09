@echo off
title NKP Hospital Device Agent (Computer Name, IP & MAC)
echo ============================================================
echo   Nakornping Hospital Local Device Info Agent
echo   Endpoint: http://127.0.0.1:47891/api/system-device-info
echo ============================================================
where node >nul 2>nul
if %errorlevel%==0 (
  node "%~dp0nkp-device-agent.mjs"
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0nkp-device-agent.ps1"
)
pause
