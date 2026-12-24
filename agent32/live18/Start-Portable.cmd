@echo off
setlocal
cd /d "%~dp0"
if not exist "OBS-Studio\bin\64bit\obs64.exe" goto missing
if not exist "Mango-Live.exe" goto missing
pushd "OBS-Studio\bin\64bit" || goto missing
start "" "obs64.exe" --portable --disable-updater
popd
"Mango-Live.exe"
exit /b %errorlevel%
:missing
echo Please extract the entire Mango Live Portable archive first.
pause
exit /b 1
