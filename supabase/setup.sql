-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
create table public.user_data (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 500000),
  updated_at timestamptz not null default now()
);
-- Row level security: a signed-in person can only ever touch their own row.
alter table public.user_data enable row level security;
create policy "own row" on public.user_data for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.user_data from anon;
grant select, insert, update, delete on public.user_data to authenticated;

-- Lets people delete their own account (their row goes with it) without any secret key in the app.
create function public.delete_user() returns void language sql security definer set search_path = ''
  as $$ delete from auth.users where id = auth.uid(); $$;
revoke execute on function public.delete_user() from public, anon;
grant execute on function public.delete_user() to authenticated;
