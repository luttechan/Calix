-- Calix Cloud 1. Run once in a new Supabase project. Keep calix_private out of Exposed schemas.
begin;
create schema calix_private;
revoke all on schema calix_private from public, anon, authenticated;
grant usage on schema calix_private to authenticated;

create table calix_private.snapshots (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  saved_at timestamptz not null default clock_timestamp(),
  envelope text not null check (octet_length(envelope) between 50 and 2796204),
  primary key (owner_id, revision)
);
alter table calix_private.snapshots enable row level security;
alter table calix_private.snapshots force row level security;
revoke all on calix_private.snapshots from public, anon, authenticated;
grant select, insert (revision, envelope) on calix_private.snapshots to authenticated;
create policy calix_read_own on calix_private.snapshots
  for select to authenticated using (owner_id = (select auth.uid()));
create policy calix_write_own on calix_private.snapshots
  for insert to authenticated with check (owner_id = (select auth.uid()));

create function public.calix_head() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce((
    select jsonb_build_object('revision', revision, 'savedAt', saved_at, 'body', envelope)
    from calix_private.snapshots where owner_id = auth.uid()
    order by revision desc limit 1
  ), '{"revision":0}'::jsonb)
$$;

create function public.calix_put(p_expected integer, p_body text) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  current_revision integer;
  used_bytes bigint;
begin
  if auth.uid() is null then raise exception 'login_required' using errcode = '42501'; end if;
  select coalesce(max(revision), 0), coalesce(sum(octet_length(envelope)), 0)
  into current_revision, used_bytes from calix_private.snapshots where owner_id = auth.uid();
  if p_expected is distinct from current_revision then
    raise exception 'calix_conflict' using errcode = 'PT409';
  end if;
  -- Development quota for the free tier. Never discard previous saves.
  if used_bytes + octet_length(p_body) > 16777216 then
    raise exception 'calix_quota' using errcode = 'PT413';
  end if;
  insert into calix_private.snapshots (revision, envelope) values (current_revision + 1, p_body);
  return current_revision + 1;
exception when unique_violation then
  raise exception 'calix_conflict' using errcode = 'PT409';
end $$;

revoke all on function public.calix_head(), public.calix_put(integer,text) from public, anon;
grant execute on function public.calix_head(), public.calix_put(integer,text) to authenticated;
notify pgrst, 'reload schema';
commit;
