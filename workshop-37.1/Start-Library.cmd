@echo off
setlocal
set "MANGO_SHELF=%~f1"
if not defined MANGO_SHELF set "MANGO_SHELF=%~dp0examples\Offline"
set "PROJECT=%~2"
if not defined PROJECT set "PROJECT=%~dp0demo"
if defined MANGO35_PYTHON goto custom
if exist "%~dp0runtime-win64\python.exe" set "MANGO35_PYTHON=%~dp0runtime-win64\python.exe"
if defined MANGO35_PYTHON goto custom
where py.exe >nul 2>&1
if errorlevel 1 goto python
py -3 -I -B "%~dp0app\server.py" --hub --project "%PROJECT%"
goto done
:python
python.exe -I -B "%~dp0app\server.py" --hub --project "%PROJECT%"
goto done
:custom
"%MANGO35_PYTHON%" -I -B "%~dp0app\server.py" --hub --project "%PROJECT%"
:done
if errorlevel 1 pause
endlocal
