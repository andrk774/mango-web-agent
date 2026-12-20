@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
 echo Для запуска нужен Node.js 22 или новее.
 pause
 exit /b 1
)
node.exe mango.cjs --config
echo.
echo T3 Code - Settings - Tools - Add MCP server
echo Файл настроек не изменялся. Скопируйте настройки сервера mango-local.
pause
