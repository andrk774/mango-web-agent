@echo off
setlocal
cd /d "%~dp0"
"%~dp0runtime-win64\python.exe" -I -B "%~dp0app\server.py" --usb-service --device-only --project "%~dp0demo"
if errorlevel 1 pause
endlocal
