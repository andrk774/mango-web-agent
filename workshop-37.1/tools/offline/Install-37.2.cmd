@echo off
setlocal
chcp 65001 >nul
set "OLD=%~1"
if not defined OLD if exist "%~dp0..\Mango-37.1-Compute\runtime-win64\python.exe" set "OLD=%~dp0..\Mango-37.1-Compute"
if not defined OLD if exist "%~dp0..\Mango-37.1-Physics\runtime-win64\python.exe" set "OLD=%~dp0..\Mango-37.1-Physics"
if not defined OLD set "OLD=%~dp0..\Mango-37.1-R2"
if not exist "%OLD%\runtime-win64\python.exe" (
  echo Перетащите папку установленной Mango 37.1 R2, Physics или Compute на этот файл.
  pause
  exit /b 1
)
"%OLD%\runtime-win64\python.exe" -I -B -X utf8 "%~dp0install.py" "%OLD%"
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
