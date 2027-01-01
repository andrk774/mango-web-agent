@echo off
setlocal DisableDelayedExpansion
set "PROJECT=%~1"
if defined PROJECT if "%PROJECT:~-1%"=="\" set "PROJECT=%PROJECT%."
if defined MANGO35_PYTHON goto custom
if exist "%~dp0runtime-win64\python.exe" set "MANGO35_PYTHON=%~dp0runtime-win64\python.exe"
if defined MANGO35_PYTHON goto custom
where py.exe >nul 2>&1
if errorlevel 1 goto python
py -3 -I -B -X utf8 "%~dp0app\server.py" --hub --device-only --project "%PROJECT%"
goto done
:python
python.exe -I -B -X utf8 "%~dp0app\server.py" --hub --device-only --project "%PROJECT%"
goto done
:custom
"%MANGO35_PYTHON%" -I -B -X utf8 "%~dp0app\server.py" --hub --device-only --project "%PROJECT%"
:done
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" if not defined MANGO3821_NO_PAUSE pause
exit /b %RESULT%
