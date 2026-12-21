begin;

-- The old INSERT policy read messages from inside its own check, which also
-- blocked active conversations with SQLSTATE 42P17. Only the pending request
-- needs to inspect the existing messages. Lock the conversation before
-- set_message_identity updates its last message, including for bulk inserts.
create function school_private.check_chat_request()
returns trigger language plpgsql security definer set search_path=''
as $$
declare thread public.conversations%rowtype;
begin
  select * into thread from public.conversations c
  where c.id=new.conversation_id and auth.uid() in (c.participant_1_id,c.participant_2_id)
    and c.school_id=public.get_user_school_id(auth.uid()) for update;
  if not found or new.sender_id is distinct from auth.uid() or thread.status not in ('pending','active') then
    raise exception 'Conversation unavailable' using errcode='42501';
  end if;
  if thread.status='pending' and (
    auth.uid()<>thread.initiated_by or thread.last_message_at is not null or
    exists(select 1 from public.messages m where m.conversation_id=thread.id)
  ) then
    raise exception 'Waiting for recipient approval' using errcode='42501';
  end if;
  new.is_read := false;
  return new;
end;
$$;
revoke all on function school_private.check_chat_request() from public,anon,authenticated;
create trigger check_chat_request before insert on public.messages
  for each row execute function school_private.check_chat_request();

alter policy "Users can send one request message" on public.messages
with check (
  sender_id=auth.uid() and exists (
    select 1 from public.conversations c
      where c.id=conversation_id and c.initiated_by=auth.uid() and c.status='pending'
        and auth.uid() in (c.participant_1_id,c.participant_2_id)
        and c.school_id=public.get_user_school_id(auth.uid())
  )
);

commit;
