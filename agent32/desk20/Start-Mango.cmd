@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\python.exe" (
  echo Please extract the complete ZIP first.
  pause
  exit /b 1
)
"runtime\python.exe" -B -X utf8 "desk20\launch.py"
if errorlevel 1 (
  echo Check that the ZIP was fully extracted and port 37820 is free.
  pause
)
endlocal
