# Konfiguracja Supabase dla Apka-Instruktor

Poniżej znajdziesz instrukcję krok po kroku, jak uruchomić darmowy backend w Supabase, zabezpieczyć bazę pytań i dodawać konta użytkownikom.

---

## 1. Utwórz projekt w Supabase
1. Wejdź na [https://supabase.com](https://supabase.com) i zaloguj się (np. przez GitHub).
2. Kliknij **New project**, wybierz organizację, wpisz nazwę (np. `apka-instruktor`), ustaw silne hasło bazy i wybierz region **Central EU (Frankfurt)** lub najbliższy.
3. Poczekaj ok. 1–2 minuty na utworzenie projektu.

## 2. Wgraj schemat bazy i polityki bezpieczeństwa
1. W menu po lewej wejdź w **SQL Editor** -> **New query**.
2. Skopiuj całą zawartość pliku `supabase/schema.sql` i wklej do edytora.
3. Kliknij **Run** (powinno pojawić się `Success. No rows returned`).

## 3. Wyłącz publiczną rejestrację
1. W menu po lewej wejdź w **Authentication** -> **Providers** (lub **Sign In / Providers** -> **Email**).
2. Upewnij się, że dostawca **Email** jest włączony.
3. W **Authentication** -> **Sign In / Up** (lub **Settings**) odznacz **Allow new users to sign up** (lub ustaw tylko tworzenie przez admina). Dzięki temu nikt z zewnątrz sam nie założy konta.

## 4. Wgraj plik `questions.json` do prywatnego Storage
1. W menu po lewej wejdź w **Storage**.
2. Otwórz bucket **`apka-data`** (utworzony przez `schema.sql`, oznaczony jako prywatny).
3. Kliknij **Upload file** i wgraj plik `data/questions.json` z tego projektu (bezpośrednio do katalogu głównego bucketa jako `questions.json`).

> Plik `questions.json` jest chroniony polityką RLS — nikt niezalogowany lub z zablokowanym kontem nie może go pobrać.

## 5. Wpisz dane projektu do `public/config.js`
1. W Supabase wejdź w **Project Settings** (ikona koła zębatego) -> **Data API** / **API Keys**.
2. Skopiuj:
   - **Project URL** (np. `https://xyzxyz.supabase.co`)
   - **anon / public key** (lub `publishable` key)
3. Otwórz plik `public/config.js` i uzupełnij:
   ```js
   window.APKA_CONFIG = {
     SUPABASE_URL: 'https://TWOJ-PROJEKT.supabase.co',
     SUPABASE_ANON_KEY: 'TWOJ-KLUCZ-ANON',
     LOGIN_DOMAIN: 'apka-instruktor.local',
     QUESTIONS_BUCKET: 'apka-data',
     QUESTIONS_PATH: 'questions.json'
   };
   ```

## 6. Zbuduj plik `Apka-Instruktor.exe`
Po uzupełnieniu `public/config.js` uruchom w folderze projektu:
```powershell
dotnet publish LauncherApp\ApkaInstruktor.csproj -c Release -r win-x64 -o dist
```
Gotowy plik znajdziesz w `dist/Apka-Instruktor.exe`. Nie zawiera on już `questions.json` — pytania są pobierane z Supabase dopiero po zalogowaniu.

---

## 7. Jak dodawać i wyłączać użytkowników
### Dodawanie nowego użytkownika
1. Wejdź w **Authentication** -> **Users** -> **Add user** -> **Create new user**.
2. W polu **Email** wpisz krótki login z domeną techniczną z `config.js`, np.:
   `janek123@apka-instruktor.local`
3. Wpisz hasło i **zaznacz `Auto Confirm User`** (bardzo ważne, bo domena `.local` nie odbiera maili).
4. Kliknij **Create user**.
5. Przekaż użytkownikowi sam login (`janek123`) i hasło — aplikacja sama dopisze `@apka-instruktor.local` podczas logowania.

### Blokowanie dostępu / ustawianie daty wygaśnięcia
1. Wejdź w **Table Editor** -> tabela **`profiles`**.
2. Znajdź użytkownika po kolumnie `login`:
   - Aby natychmiast zablokować dostęp: zmień `is_active` na `false`.
   - Aby nadać dostęp czasowy: wpisz datę i godzinę w kolumnie `expires_at`.
