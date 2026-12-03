-- Apka-Instruktor: schemat bazy i polityki RLS dla Supabase
-- Wklej całość do Supabase Dashboard -> SQL Editor i kliknij Run.

-- 1. Tabela profili użytkowników (powiązana z auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  login text unique not null,
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- 2. Tabela postępów użytkownika (odpowiedzi + historia egzaminów)
create table if not exists public.user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{"answered":{},"lastQuestionId":1,"examHistory":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 3. Funkcja pomocnicza sprawdzająca aktywny dostęp zalogowanego użytkownika
create or replace function public.has_active_access()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
      and (expires_at is null or expires_at > now())
  );
$$;

-- 4. Automatyczne tworzenie rekordu w public.profiles przy dodaniu użytkownika w Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, login)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'login'), ''),
      split_part(coalesce(new.email, new.id::text), '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Włączenie RLS na tabelach
alter table public.profiles enable row level security;
alter table public.user_progress enable row level security;

-- Polityki dla public.profiles (klient może tylko odczytać swój własny profil)
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Polityki dla public.user_progress (odczyt/zapis tylko dla własnego, aktywnego konta)
drop policy if exists "Active users can read own progress" on public.user_progress;
create policy "Active users can read own progress"
  on public.user_progress
  for select
  to authenticated
  using (auth.uid() = user_id and public.has_active_access());

drop policy if exists "Active users can insert own progress" on public.user_progress;
create policy "Active users can insert own progress"
  on public.user_progress
  for insert
  to authenticated
  with check (auth.uid() = user_id and public.has_active_access());

drop policy if exists "Active users can update own progress" on public.user_progress;
create policy "Active users can update own progress"
  on public.user_progress
  for update
  to authenticated
  using (auth.uid() = user_id and public.has_active_access())
  with check (auth.uid() = user_id and public.has_active_access());

-- 6. Prywatny bucket Storage na bazę pytań (questions.json)
insert into storage.buckets (id, name, public)
values ('apka-data', 'apka-data', false)
on conflict (id) do nothing;

drop policy if exists "Active users can read apka-data" on storage.objects;
create policy "Active users can read apka-data"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'apka-data' and public.has_active_access());

-- 7. Uprawnienia tabel dla roli authenticated (wymagane obok RLS)
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update on public.user_progress to authenticated;

-- 8. Rozwiązywanie krótkiego loginu na przypisany adres e-mail (do logowania i resetu hasła)
create or replace function public.resolve_login_email(p_login text)
returns text
language sql
security definer
stable
set search_path = public, auth
as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.login) = lower(trim(p_login))
  limit 1;
$$;

grant execute on function public.resolve_login_email(text) to anon, authenticated;
