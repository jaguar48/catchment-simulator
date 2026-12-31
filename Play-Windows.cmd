@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 22 or 24 and try again.
 pause
 exit /b 1
)
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:8190/"
node play.mjs
pause
