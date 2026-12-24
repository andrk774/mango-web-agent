@echo off
setlocal
cd /d "%~dp0"
"runtime\python.exe" -B -X utf8 "desk20\telegram_link.py"
pause
endlocal
