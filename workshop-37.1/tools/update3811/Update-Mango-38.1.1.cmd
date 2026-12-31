@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
set "MANGO3811_PREVIOUS=%~f1"
if defined MANGO3811_PREVIOUS goto validate
if exist "%~dp0..\runtime-win64\python.exe" for %%D in ("%~dp0..") do set "MANGO3811_PREVIOUS=%%~fD"
:validate
if not defined MANGO3811_PREVIOUS goto usage
if not exist "%MANGO3811_PREVIOUS%\runtime-win64\python.exe" goto usage
if not exist "%MANGO3811_PREVIOUS%\app\server.py" goto usage
if not exist "%MANGO3811_PREVIOUS%\app\project373.txt" if not exist "%MANGO3811_PREVIOUS%\demo\" goto usage
"%MANGO3811_PREVIOUS%\runtime-win64\python.exe" -I -B -X utf8 "%~dp0apply.py"
set "RESULT=%ERRORLEVEL%"
goto finish
:usage
echo Перетащите папку установленного Mango 38.1 на Update-Mango-38.1.1.cmd.
echo В ней должны быть папки app, demo и runtime-win64.
set "RESULT=1"
:finish
if not defined MANGO3811_NO_PAUSE pause
exit /b %RESULT%
