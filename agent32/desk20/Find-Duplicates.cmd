@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\python.exe" (
  echo Please extract the complete ZIP first.
  pause
  exit /b 1
)
"runtime\python.exe" -B -X utf8 "duplicates23.py"
set "result=%errorlevel%"
pause
exit /b %result%
