@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\python.exe" (
  echo Extract the complete ZIP before starting Mango.
  pause
  exit /b 1
)
if not exist "%SystemRoot%\System32\vcomp140.dll" echo Local GGUF needs Microsoft Visual C++ Redistributable x64. See README_RU.md.
"runtime\python.exe" -B -X utf8 "device19\launch.py"
if errorlevel 1 (
  echo Check that the ZIP was fully extracted and port 37819 is free.
  pause
)
endlocal
