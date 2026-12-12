@echo off
title Apka-Instruktor - Kopia lokalna (Dev + Supabase)
cd /d "%~dp0"
set APKA_DEV=1
echo Uruchamianie lokalnej kopii Apka-Instruktor (z aktualnymi plikami z dysku i synchronizacja Supabase)...
dotnet run --project LauncherApp\ApkaInstruktor.csproj
if errorlevel 1 (
    echo.
    echo [BLAD] Nie udalo sie uruchomic aplikacji. Upewnij sie, ze .NET 8 SDK jest zainstalowany.
    pause
)
