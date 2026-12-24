@echo off
setlocal
if "%~1"=="" goto help
set "MANGO_AGENT_ROOT=%~f1"
if not exist "%MANGO_AGENT_ROOT%\run.py" goto help
if not defined MANGO_AGENT_PYTHON set "MANGO_AGENT_PYTHON=%MANGO_AGENT_ROOT%\.venv\Scripts\python.exe"
if not exist "%MANGO_AGENT_PYTHON%" goto help
"%MANGO_AGENT_PYTHON%" -I -B "%~dp0app\platform36.py" agent "%MANGO_AGENT_ROOT%"
if errorlevel 1 pause
exit /b %errorlevel%
:help
echo Start-Web-Agent.cmd "C:\Path to Web Agent"
echo Specify the Python with installed Web Agent dependencies in MANGO_AGENT_PYTHON.
pause
exit /b 1
