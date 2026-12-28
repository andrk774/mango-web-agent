@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
set "MANGO374_PREVIOUS=%~f1"
if defined MANGO374_PREVIOUS goto validate
if exist "%~dp0..\runtime-win64\python.exe" for %%D in ("%~dp0..") do set "MANGO374_PREVIOUS=%%~fD"
:validate
if not defined MANGO374_PREVIOUS goto usage
if not exist "%MANGO374_PREVIOUS%\runtime-win64\python.exe" goto usage
if not exist "%MANGO374_PREVIOUS%\app\server.py" goto usage
if not exist "%MANGO374_PREVIOUS%\demo\" goto usage
echo Проверяю файлы и собираю Mango 37.4 рядом со старой версией...
"%MANGO374_PREVIOUS%\runtime-win64\python.exe" -I -B -X utf8 "%~dp0apply.py"
set "RESULT=%ERRORLEVEL%"
goto finish
:usage
echo Перетащите папку установленного Mango 37.3 или 37.2 на Update-Mango-37.4.cmd.
echo В ней должны быть папки app, demo и runtime-win64.
set "RESULT=1"
:finish
if not defined MANGO374_NO_PAUSE pause
exit /b %RESULT%
