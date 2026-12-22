-- Encrypted, temporary transit between Aurora and Vesper. No object links or personal filenames.
-- One short lived row per delivery. A database restart after a crash can discard undelivered rows.
-- The sender always keeps the local original. No changes to previous backups.
begin;
create schema if not exists calix_private;
revoke all on schema calix_private from public,anon;
grant usage on schema calix_private to authenticated;

create unlogged table if not exists calix_private.photo_transit (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 channel text not null check(channel ~ '^[0-9a-f]{32}$'),
 transfer_id text not null check(transfer_id ~ '^[0-9a-f]{32}$'),
 sender text not null check(sender in ('aurora','vesper')),
 contents bytea not null check(octet_length(contents) between 65 and 3145728),
 queued_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '7 days'),
 primary key(owner_id,channel,transfer_id)
);
create index if not exists calix_photo_expiry on calix_private.photo_transit(expires_at);
alter table calix_private.photo_transit enable row level security;
alter table calix_private.photo_transit force row level security;
revoke all on calix_private.photo_transit from public,anon,authenticated;
grant select,insert(channel,transfer_id,sender,contents),delete on calix_private.photo_transit to authenticated;
drop policy if exists photo_own on calix_private.photo_transit;
create policy photo_own on calix_private.photo_transit for all to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

create or replace function public.calix_photo_list(p_channel text)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 delete from calix_private.photo_transit where owner_id=auth.uid() and expires_at<=now();
 return (select coalesce(jsonb_agg(jsonb_build_object(
   'id',transfer_id,'sender',sender,'bytes',octet_length(contents),
   'expires',floor(extract(epoch from expires_at))::bigint
 ) order by queued_at,transfer_id),'[]'::jsonb)
 from calix_private.photo_transit where owner_id=auth.uid() and channel=p_channel and expires_at>now());
end $$;

create or replace function public.calix_photo_put(p_channel text,p_id text,p_sender text,p_body text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare payload bytea; previous bytea; uid uuid := auth.uid();
begin
 if uid is null or p_sender not in ('aurora','vesper') or p_id !~ '^[0-9a-f]{32}$'
    or p_channel !~ '^[0-9a-f]{32}$' or p_body is null or octet_length(p_body)>4194304
 then raise sqlstate 'PT400' using message='photo'; end if;
 payload := decode(p_body,'base64');
 if octet_length(payload) not between 65 and 3145728 then raise sqlstate 'PT413' using message='photo'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,17544));
 delete from calix_private.photo_transit where owner_id=uid and expires_at<=now();
 select contents into previous from calix_private.photo_transit
 where owner_id=uid and channel=p_channel and transfer_id=p_id and sender=p_sender;
 if found then
   if previous=payload then return true; end if;
   raise sqlstate 'PT409' using message='changed';
 end if;
 if (select count(*)>=48 or coalesce(sum(octet_length(contents)),0)+octet_length(payload)>33554432
     from calix_private.photo_transit where owner_id=uid)
 then raise sqlstate 'PT413' using message='photo'; end if;
 insert into calix_private.photo_transit(channel,transfer_id,sender,contents)
 values (p_channel,p_id,p_sender,payload);
 return true;
end $$;

create or replace function public.calix_photo_get(p_channel text,p_id text,p_sender text)
returns jsonb language sql security invoker stable set search_path='' as $$
 select jsonb_build_object('body',replace(encode(contents,'base64'),chr(10),''))
 from calix_private.photo_transit where owner_id=auth.uid() and channel=p_channel
 and transfer_id=p_id and sender=p_sender and expires_at>now()
$$;

-- The client acknowledges exactly the encrypted bytes that have been saved and read back.
-- Replaying an acknowledgment after a lost HTTP response cannot erase a newer transfer.
create or replace function public.calix_photo_ack(p_channel text,p_id text,p_sender text,p_digest text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return false; end if;
 delete from calix_private.photo_transit where owner_id=auth.uid() and channel=p_channel
   and transfer_id=p_id and sender=p_sender and encode(sha256(contents),'hex')=p_digest;
 return not exists (select 1 from calix_private.photo_transit
                    where owner_id=auth.uid() and channel=p_channel and transfer_id=p_id);
end $$;
revoke all on function public.calix_photo_list(text),public.calix_photo_put(text,text,text,text),
  public.calix_photo_get(text,text,text),public.calix_photo_ack(text,text,text,text) from public,anon,authenticated;
grant execute on function public.calix_photo_list(text),public.calix_photo_put(text,text,text,text),
  public.calix_photo_get(text,text,text),public.calix_photo_ack(text,text,text,text) to authenticated;
do $expiry$ begin
 if exists(select from pg_available_extensions where name='pg_cron') then
 create extension if not exists pg_cron;
 perform cron.schedule('calix-photo-expiry-v1','*/10 * * * *',
  'delete from calix_private.photo_transit where expires_at<=now()');
 end if;
end $expiry$;
notify pgrst, 'reload schema';
commit;
