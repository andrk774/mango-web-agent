@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0MangoControlDeck.exe" (
  echo Please extract the entire Mango Control Deck archive first.
  pause
  exit /b 1
)
start "" "%~dp0MangoControlDeck.exe" --open-settings
