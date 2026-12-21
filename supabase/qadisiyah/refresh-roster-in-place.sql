begin;

create or replace function school_sync.refresh_merged_qadisiyah_directory()
returns jsonb
language sql
set search_path = ''
as $$
  select public.school_reconcile_qadisiyah_directory(
    (
      select coalesce(
        jsonb_agg(jsonb_build_object('username', s.username, 'full_name', s.name, 'cls', s.cls) order by s.username),
        '[]'::jsonb
      )
      from public.students s
      where s.username ~ '^s[0-9]{4}$'
    ),
    true
  );
$$;

revoke all on function school_sync.refresh_merged_qadisiyah_directory() from public, anon, authenticated;

-- Switch the existing job only once the production site points to this database.
select cron.schedule(
  'qadisiyah-directory-hourly',
  '17 * * * *',
  'select school_sync.refresh_merged_qadisiyah_directory();'
);

commit;
