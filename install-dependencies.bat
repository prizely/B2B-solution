@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows-dependencies.ps1" %*
set "result=%errorlevel%"
if "%~1"=="" pause
exit /b %result%
