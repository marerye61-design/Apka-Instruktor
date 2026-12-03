-- Apka-Instruktor: schemat bazy i polityki RLS dla Supabase
-- Wklej całość do Supabase Dashboard -> SQL Editor i kliknij Run.

-- 1. Tabela profili użytkowników (powiązana z auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  login text unique not null,
  is_active boolean not null default true,
  expires_at timestamptz,
  is_admin boolean not null default false,
  mobile_only boolean not null default false,
  bound_device_id text,
  bound_device_label text,
  bound_pc_id text,
  bound_pc_label text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.profiles add column if not exists mobile_only boolean not null default false;
alter table public.profiles add column if not exists bound_device_id text;
alter table public.profiles add column if not exists bound_device_label text;
alter table public.profiles add column if not exists bound_pc_id text;
alter table public.profiles add column if not exists bound_pc_label text;
alter table public.profiles add column if not exists last_seen_at timestamptz;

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

-- 9. Weryfikacja urządzenia i przypisanie konta do jednego telefonu
create or replace function public.verify_and_bind_device(
  p_platform text,
  p_device_id text,
  p_device_label text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prof public.profiles%rowtype;
  v_platform text := lower(coalesce(trim(p_platform), ''));
  v_device_id text := trim(coalesce(p_device_id, ''));
  v_label text := nullif(trim(coalesce(p_device_label, '')), '');
  v_bound_now boolean := false;
begin
  select * into v_prof from public.profiles where id = auth.uid();
  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'Nie znaleziono profilu użytkownika.');
  end if;

  if not v_prof.is_active or (v_prof.expires_at is not null and v_prof.expires_at <= now()) then
    return jsonb_build_object('allowed', false, 'reason', 'Twoje konto jest nieaktywne lub dostęp wygasł. Skontaktuj się z administratorem.');
  end if;

  if v_prof.mobile_only then
    if v_platform = 'android' then
      if v_device_id = '' then
        return jsonb_build_object('allowed', false, 'reason', 'Nie udało się zidentyfikować telefonu.');
      end if;
      if v_prof.bound_device_id is null then
        update public.profiles
        set bound_device_id = v_device_id,
            bound_device_label = v_label,
            last_seen_at = now()
        where id = auth.uid();
        v_prof.bound_device_label := v_label;
        v_bound_now := true;
      elsif v_prof.bound_device_id <> v_device_id then
        return jsonb_build_object(
          'allowed', false,
          'reason', 'To konto jest przypisane do innego telefonu (' || coalesce(v_prof.bound_device_label, 'nieznane urządzenie') || ').'
        );
      end if;
    elsif v_platform = 'windows' then
      if v_prof.bound_pc_id is null or v_device_id = '' or v_prof.bound_pc_id <> v_device_id then
        return jsonb_build_object('allowed', false, 'reason', 'To konto nie ma dostępu z tego komputera.');
      end if;
    else
      return jsonb_build_object('allowed', false, 'reason', 'To konto jest przypisane wyłącznie do autoryzowanych urządzeń.');
    end if;
  end if;

  update public.profiles set last_seen_at = now() where id = auth.uid();

  return jsonb_build_object(
    'allowed', true,
    'bound_now', v_bound_now,
    'is_admin', v_prof.is_admin,
    'login', v_prof.login,
    'bound_device_label', v_prof.bound_device_label
  );
end;
$$;

grant execute on function public.verify_and_bind_device(text, text, text) to authenticated;

-- 10. Funkcje Panelu Admina (dostępne wyłącznie dla is_admin = true)
create or replace function public.admin_list_users()
returns jsonb
language plpgsql
security definer
stable
set search_path = public, auth
as $$
declare
  v_result jsonb;
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and is_admin = true and is_active = true
  ) then
    raise exception 'Brak uprawnień administratora';
  end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.login), '[]'::jsonb)
  into v_result
  from (
    select
      p.id,
      p.login,
      u.email,
      p.is_active,
      p.expires_at,
      p.is_admin,
      p.mobile_only,
      p.bound_device_label,
      p.last_seen_at,
      coalesce(up.data, '{"answered":{},"examHistory":[],"favorites":[]}'::jsonb) as progress
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_progress up on up.user_id = p.id
  ) t;

  return v_result;
end;
$$;

create or replace function public.admin_update_user(
  p_user_id uuid,
  p_is_active boolean,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and is_admin = true and is_active = true
  ) then
    raise exception 'Brak uprawnień administratora';
  end if;

  if p_user_id = auth.uid() and not p_is_active then
    raise exception 'Nie możesz zablokować własnego konta administratora.';
  end if;

  update public.profiles
  set is_active = p_is_active,
      expires_at = p_expires_at
  where id = p_user_id;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_update_user(uuid, boolean, timestamptz) to authenticated;
