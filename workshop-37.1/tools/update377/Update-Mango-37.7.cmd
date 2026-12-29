@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
set "MANGO377_PREVIOUS=%~f1"
if defined MANGO377_PREVIOUS goto validate
if exist "%~dp0..\runtime-win64\python.exe" for %%D in ("%~dp0..") do set "MANGO377_PREVIOUS=%%~fD"
:validate
if not defined MANGO377_PREVIOUS goto usage
if not exist "%MANGO377_PREVIOUS%\runtime-win64\python.exe" goto usage
if not exist "%MANGO377_PREVIOUS%\app\server.py" goto usage
if not exist "%MANGO377_PREVIOUS%\demo\" goto usage
"%MANGO377_PREVIOUS%\runtime-win64\python.exe" -I -B -X utf8 "%~dp0apply.py"
set "RESULT=%ERRORLEVEL%"
goto finish
:usage
echo Перетащите папку установленного Mango 37.6, 37.5.1, 37.5, 37.4, 37.3 или 37.2 Automation R2 на Update-Mango-37.7.cmd.
echo В ней должны быть папки app, demo и runtime-win64.
set "RESULT=1"
:finish
if not defined MANGO377_NO_PAUSE pause
exit /b %RESULT%
