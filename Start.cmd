@echo off
chcp 65001 >nul
setlocal
set "NODE=node"
if exist "%~dp0node.exe" set "NODE=%~dp0node.exe"
"%NODE%" "%~dp0windows\run.cjs"
pause
