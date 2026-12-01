# Apka-Instruktor

Osobny projekt aplikacji desktopowej PC do nauki i egzaminów na instruktora nauki jazdy kat. B (baza 825 pytań PoRD/UoKP/metodyki odfiltrowana pod zakres kat. B i stan prawny 2026 r. + 388 ilustracji).

## Struktura projektu
- `public/` — interfejs webowy (`index.html`, `app.js`, `styles.css`, `config.js`, `supabase-client.js`)
- `data/` — ilustracje (`images/`) oraz lokalna kopia `questions.json` (ignorowana przez Git, trzymana w Supabase Storage)
- `supabase/` — schemat bazy i polityki RLS (`schema.sql`) oraz instrukcja konfiguracji (`SETUP_SUPABASE.md`)
- `LauncherApp/` — aplikacja desktopowa Windows C# (.NET 8 + WebView2) kompilowana do `dist/Apka-Instruktor.exe`
- `AndroidApp/` — aplikacja Android (WebView + `WebViewAssetLoader` + blokada systemowego skalowania czcionki) budowana do `dist/Apka-Instruktor.apk`

## Konfiguracja Supabase i auto-aktualizacje (GitHub Releases)
Konta użytkowników, postępy nauki oraz chroniona baza pytań (`questions.json`) są obsługiwane przez **Supabase** — plik `questions.json` nie jest zaszyty w `.exe` ani w `.apk`.
Obie aplikacje (Windows i Android) przy starcie sprawdzają najnowsze wydanie w GitHub Releases (`marerye61-design/Apka-Instruktor`) i proponują pobranie nowszej wersji.

## Budowanie wersji standalone (.exe i .apk)
```powershell
dotnet publish LauncherApp\ApkaInstruktor.csproj -c Release -r win-x64 -o dist
```
```powershell
cd AndroidApp
gradle assembleDebug
```
