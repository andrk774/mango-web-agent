@echo off
setlocal DisableDelayedExpansion
if "%~1"=="" (
  echo Drag the original Mango-Web-Agent 32.1.1 folder onto Update.cmd
  pause
  exit /b 1
)
if exist "%~dp0..\Mango-Windows\python.exe" (
  "%~dp0..\Mango-Windows\python.exe" -I -B -X utf8 "%~dp0update.py" "%~1"
) else (
  python -I -B -X utf8 "%~dp0update.py" "%~1"
)
set "rc=%errorlevel%"
if not defined MANGO322_NO_PAUSE pause
exit /b %rc%
