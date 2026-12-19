-- New table only. Fail if an object already uses this name.
begin;
create table public.clarity_reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  envelope text not null check (length(envelope) between 64 and 3000000 and envelope like 'OT1.%')
);
create index clarity_reports_owner_created on public.clarity_reports(owner_id,created_at desc);
alter table public.clarity_reports enable row level security;
revoke all on public.clarity_reports from anon, authenticated, public;
grant select, delete on public.clarity_reports to authenticated;
grant insert(envelope) on public.clarity_reports to authenticated;
create policy read_own on public.clarity_reports for select to authenticated using ((select auth.uid())=owner_id);
create policy save_own on public.clarity_reports for insert to authenticated with check ((select auth.uid())=owner_id);
create policy delete_own on public.clarity_reports for delete to authenticated using ((select auth.uid())=owner_id);
commit;
