@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "FORMA_NODE="
where node.exe >nul 2>&1 || goto missing
where codex >nul 2>&1 || goto missing
call codex mcp get mango-forma >nul 2>&1
if not errorlevel 1 (
  echo Имя mango-forma уже занято. Существующее подключение не изменено.
  pause
  exit /b 1
)
for /f "delims=" %%N in ('where node.exe') do if not defined FORMA_NODE set "FORMA_NODE=%%N"
call codex mcp add mango-forma -- "%FORMA_NODE%" "%~dp0mango.cjs"
if errorlevel 1 goto missing
echo Откройте новый сеанс Codex и вызовите forma_status.
pause
exit /b 0
:missing
echo Проверьте Node.js 22+ и Codex CLI или используйте T3-Setup.cmd для получения JSON.
pause
exit /b 1
