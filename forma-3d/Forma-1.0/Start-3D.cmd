@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "BASE="
if exist "..\Mango-Forma\runtime\python.exe" set "BASE=..\Mango-Forma"
if not defined BASE if exist "..\runtime\python.exe" set "BASE=.."
if not defined BASE if exist "..\..\Mango-Forma\runtime\python.exe" set "BASE=..\..\Mango-Forma"
if not defined BASE if exist "..\Mango-Forma-0.6-Offline-Windows-x64\Mango-Forma\runtime\python.exe" set "BASE=..\Mango-Forma-0.6-Offline-Windows-x64\Mango-Forma"
if not defined BASE if exist "..\..\Mango-Forma-0.6-Offline-Windows-x64\Mango-Forma\runtime\python.exe" set "BASE=..\..\Mango-Forma-0.6-Offline-Windows-x64\Mango-Forma"
if not defined BASE goto missing
if not exist "%BASE%\engine\models\triposr-q8.pt" goto missing
if not exist "%BASE%\runtime\python313._pth" goto missing
for %%I in ("%BASE%\engine\models") do set "FORMA_MODEL_DIR=%%~fI"
title Mango Forma 3D 1.0
if /i "%~1"=="check" goto check
"%BASE%\runtime\python.exe" -X utf8 "engine\launch.py"
if errorlevel 1 goto failed
exit /b 0
:check
"%BASE%\runtime\python.exe" -X utf8 "engine\check_install.py"
if errorlevel 1 goto failed
pause
exit /b 0
:failed
pause
exit /b 1
:missing
echo Не нашёл распакованную Mango Forma 0.6.
echo Расположите папки Mango-Forma и Forma-1.0 рядом. Подробности в README_RU.md.
pause
exit /b 1
