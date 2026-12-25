@echo off
setlocal
"%~dp0runtime-win64\python.exe" -I -B "%~dp0app\add368.py" "%~1"
pause
