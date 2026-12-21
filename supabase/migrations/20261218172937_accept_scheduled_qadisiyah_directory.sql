begin;

create table school_private.qadisiyah_directory_sync (
  singleton boolean primary key default true check (singleton),
  token_digest bytea not null check (octet_length(token_digest)=32),
  last_success_at timestamptz,
  last_result jsonb
);
alter table school_private.qadisiyah_directory_sync enable row level security;
revoke all on table school_private.qadisiyah_directory_sync from public,anon,authenticated;

-- The public endpoint only accepts the private token held in the source
-- project's Vault. It delegates to the fixed-school, additive directory sync.
create function public.school_receive_qadisiyah_directory(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  provided text := current_setting('request.headers',true)::jsonb->>'x-qadisiyah-sync';
  sync_result jsonb;
begin
  if coalesce(provided,'') !~ '^[a-f0-9]{64}$'
    or not exists (select 1 from school_private.qadisiyah_directory_sync
      where singleton and token_digest=extensions.digest(provided,'sha256')) then
    raise exception 'Directory sync unavailable' using errcode='42501';
  end if;
  sync_result := public.school_reconcile_qadisiyah_directory(p_rows,true);
  update school_private.qadisiyah_directory_sync set last_success_at=now(),last_result=sync_result where singleton;
  return sync_result;
end;
$$;
revoke all on function public.school_receive_qadisiyah_directory(jsonb) from public,anon,authenticated;
grant execute on function public.school_receive_qadisiyah_directory(jsonb) to anon;

commit;
