-- ============================================================
-- Manzar auth migration v2
-- Run this in the Supabase SQL editor (Dashboard → SQL Editor).
--
-- Fixes the silent profile-creation failure: the app used to INSERT into
-- public.profiles from the client, but profiles has no INSERT policy, so
-- the insert was blocked by RLS and only logged a warning. Profiles are
-- now created automatically by a trigger when a user signs up.
-- ============================================================

-- 1. Create profiles automatically for every new auth user.
--    SECURITY DEFINER lets the trigger bypass RLS safely.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, username, full_name, avatar_url, created_at, updated_at)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url',
    now(),
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Belt-and-braces: allow users to insert their own profile row
--    (covers accounts created before this trigger existed).
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- 3. Backfill profiles for any existing users that are missing one.
insert into public.profiles (id, email, username, full_name, created_at, updated_at)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'username', split_part(u.email, '@', 1)),
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'username', split_part(u.email, '@', 1)),
  now(),
  now()
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null;
