@echo off
setlocal DisableDelayedExpansion
if "%~1"=="" (
  echo Drag the original Mango-Web-Agent folder onto Update.cmd
  pause
  exit /b 1
)
python -I -B -X utf8 "%~dp0update.py" "%~1"
set "rc=%errorlevel%"
if not defined MANGO321_NO_PAUSE pause
exit /b %rc%
