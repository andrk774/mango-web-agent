@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
if errorlevel 1 exit /b 1
"runtime-win64\python.exe" -I -B -X utf8 "qa\test_automation.py" -v
set "CODE=%ERRORLEVEL%"
popd
pause
exit /b %CODE%
