@echo off
setlocal
if not defined MANGO35_PYTHON set "MANGO35_PYTHON=%~dp0runtime-win64\python.exe"
"%MANGO35_PYTHON%" -I -B "%~dp0app\mango_cli372.py" %*
exit /b %errorlevel%
