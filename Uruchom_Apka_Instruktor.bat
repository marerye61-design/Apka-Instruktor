@echo off
title Instruktor Kat. B - Baza Pytan PoRD (PC)
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo [BLAD] Nie znaleziono Node.js w systemie. Zainstaluj Node.js ze strony https://nodejs.org/
    pause
    exit /b 1
)

echo Uruchamianie serwera aplikacji Instruktor Kat. B (http://127.0.0.1:3847)...
start "InstruktorServer" /min cmd /c "node server.js"
timeout /t 1 /nobreak >nul

set "EDGE1=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
set "EDGE2=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

if exist "%EDGE1%" (
    start "" "%EDGE1%" --app=http://127.0.0.1:3847
) else if exist "%EDGE2%" (
    start "" "%EDGE2%" --app=http://127.0.0.1:3847
) else (
    start "" "http://127.0.0.1:3847"
)

echo Aplikacja zostala uruchomiona. Okno serwera dziala w tle (zminimalizowane).
