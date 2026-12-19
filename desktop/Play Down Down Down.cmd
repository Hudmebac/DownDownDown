@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Down, Down, Down

rem Launcher for the installed desktop copy. Opens the single-file game in an
rem app window (no tabs, no address bar) with Chrome or Edge, and falls back to
rem the default browser when neither is found.

set "GAME=%~dp0DownDownDown.html"
if not exist "%GAME%" (
  echo.
  echo   DownDownDown.html is missing from this folder.
  echo   Run the installer again to repair it.
  echo.
  pause
  exit /b 1
)

set "URL=file:///%GAME:\=/%"
set "BROWSER="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%LocalAppData%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%LocalAppData%\Microsoft\Edge\Application\msedge.exe"

if defined BROWSER (
  start "" "%BROWSER%" --app="%URL%" --window-size=1024,660
  exit /b 0
)

start "" "%GAME%"
exit /b 0
