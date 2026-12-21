-- Vesper has its own mailbox. Desktop backup revisions and photos are untouched.
begin;
create table calix_private.vesper_mail (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  side text not null check (side in ('aurora','vesper')),
  payload text not null check (octet_length(payload) between 40 and 22369624),
  saved_at timestamptz not null default now()
);
alter table calix_private.vesper_mail enable row level security;
alter table calix_private.vesper_mail force row level security;
revoke all on calix_private.vesper_mail from public, anon, authenticated;
grant select, insert(revision,side,payload), update(revision,side,payload,saved_at), delete on calix_private.vesper_mail to authenticated;
create policy own_vesper on calix_private.vesper_mail for all to authenticated
  using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create function public.calix_mobile_read() returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce((select jsonb_build_object('revision',revision,'side',side,'body',payload,'savedAt',saved_at)
  from calix_private.vesper_mail where owner_id=auth.uid()), '{"revision":0}'::jsonb)
$$;
create function public.calix_mobile_write(p_expected bigint,p_side text,p_body text) returns bigint
language plpgsql security invoker set search_path='' as $$
declare next_rev bigint;
begin
 if auth.uid() is null then raise exception 'login_required' using errcode='42501'; end if;
 if p_expected=0 and p_side='aurora' then
  insert into calix_private.vesper_mail(revision,side,payload) values(1,p_side,p_body)
  on conflict do nothing returning revision into next_rev;
 else
  update calix_private.vesper_mail set revision=revision+1,side=p_side,payload=p_body,saved_at=now()
  where owner_id=auth.uid() and revision=p_expected and (side='aurora' or p_side='aurora')
  returning revision into next_rev;
 end if;
 if next_rev is null then raise exception 'stale' using errcode='PT409'; end if;
 return next_rev;
end $$;
create function public.calix_mobile_clear(p_expected bigint) returns boolean language sql security invoker set search_path='' as $$
 delete from calix_private.vesper_mail where owner_id=auth.uid() and revision=p_expected returning true
$$;
revoke all on function public.calix_mobile_read(),public.calix_mobile_write(bigint,text,text),public.calix_mobile_clear(bigint) from public, anon;
grant execute on function public.calix_mobile_read(),public.calix_mobile_write(bigint,text,text),public.calix_mobile_clear(bigint) to authenticated;
notify pgrst,'reload schema';
commit;
