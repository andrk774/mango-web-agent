@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
if errorlevel 1 exit /b 1
"runtime-win64\python.exe" -I -B -X utf8 "qa\check_devices.py"
set "CODE=%ERRORLEVEL%"
if not "%CODE%"=="0" echo Test stopped. Close Mango and verify the package.
popd
pause
exit /b %CODE%
