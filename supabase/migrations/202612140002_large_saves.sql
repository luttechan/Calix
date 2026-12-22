-- Optional large encrypted saves. No changes to existing saves, owners or quota.
begin;
create table calix_private.chunks (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 part text not null check (part ~ '^[0-9a-f]{64}$'),
 body text not null check (octet_length(body) between 1 and 1398104),
 primary key(owner_id,part)
);
alter table calix_private.chunks enable row level security;
alter table calix_private.chunks force row level security;
revoke all on calix_private.chunks from public,anon,authenticated;
grant select,insert(part,body) on calix_private.chunks to authenticated;
create policy calix_chunk_read on calix_private.chunks for select to authenticated using(owner_id=(select auth.uid()));
create policy calix_chunk_write on calix_private.chunks for insert to authenticated with check(owner_id=(select auth.uid()));
create function public.calix_chunk(p_part text) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('body',(select body from calix_private.chunks where owner_id=auth.uid() and part=p_part))
$$;
create function public.calix_save_chunk(p_part text,p_data text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'login_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,42));
 if exists(select 1 from calix_private.chunks where owner_id=auth.uid() and part=p_part) then return false; end if;
 if (select coalesce(sum(octet_length(body)),0) from calix_private.chunks where owner_id=auth.uid()) + octet_length(p_data)>67108864 then
  raise exception 'calix_quota' using errcode='PT413';
 end if;
 insert into calix_private.chunks(part,body) values(p_part,p_data);
 return true;
end $$;
revoke all on function public.calix_chunk(text),public.calix_save_chunk(text,text) from public,anon;
grant execute on function public.calix_chunk(text),public.calix_save_chunk(text,text) to authenticated;
notify pgrst,'reload schema';
commit;
