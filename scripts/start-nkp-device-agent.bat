@echo off
title NKP Hospital Device Agent (Device Name & MAC)
echo ============================================================
echo   Nakornping Hospital Local Device Info Agent
echo   Endpoint: http://127.0.0.1:47891/api/system-device-info
echo ============================================================
node "%~dp0nkp-device-agent.mjs"
pause
