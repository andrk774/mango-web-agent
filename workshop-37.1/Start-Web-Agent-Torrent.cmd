@echo off
setlocal
"%~dp0runtime-win64\python.exe" -I -B -X utf8 "%~dp0app\agent_panel.py"
if errorlevel 1 pause
