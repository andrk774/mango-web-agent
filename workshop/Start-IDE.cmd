@echo off
setlocal
if not defined MANGO35_PYTHON set "MANGO35_PYTHON=%~dp0runtime-win64\python.exe"
"%MANGO35_PYTHON%" -I -B "%~dp0Start-IDE.py" "%~1" "%~2"
if errorlevel 1 pause
