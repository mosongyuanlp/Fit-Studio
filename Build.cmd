@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 20 or newer first. & pause & exit /b 1)
node scripts/check.mjs
if errorlevel 1 (echo Failed. Read the first error above. & pause & exit /b 1)
echo Open dist\FitStudio_V5_Core.html in Chrome or Edge.
pause
