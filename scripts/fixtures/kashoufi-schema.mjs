import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

// Only the Supabase services outside the application's migration history are simulated.
export async function loadKashoufiSchema(db, {transform = source => source, studentTable = 'students'} = {}) {
  await db.exec(`
    create role authenticated;
    create role anon;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, encrypted_password text, updated_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.uid', true), '')::uuid
    $$;
    create function auth.role() returns text language sql stable as $$ select current_setting('role') $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select jsonb_build_object('sub', auth.uid(), 'role', auth.role())
    $$;
    grant usage on schema auth to authenticated, anon, service_role;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(bucket_id text, name text, owner uuid, owner_id text, metadata jsonb);
    create function storage.foldername(text) returns text[] language sql immutable as $$
      select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'), 1)-1]
    $$;
    create function storage.extension(text) returns text language sql immutable as $$
      select reverse(split_part(reverse($1), '.', 1))
    $$;
    create schema extensions;
    set search_path = public, extensions;
    create function extensions.gen_random_bytes(integer) returns bytea language sql volatile as $$
      select substring(decode(string_agg(replace(gen_random_uuid()::text, '-', ''), ''), 'hex') from 1 for $1)
      from generate_series(1, ($1 + 15) / 16)
    $$;
    create schema vault;
    create table vault.decrypted_secrets(name text, decrypted_secret text);
    create publication supabase_realtime;
  `);
  const dir = new URL('../../supabase/migrations/', import.meta.url);
  const files = (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort();
  for (const file of files) {
    const source = (await readFile(new URL(file, dir), 'utf8')).trimStart();
    // This WASM build has neither pg_net nor pgcrypto. The fixture has no push secrets or passwords.
    const sql = transform(source).replace(/^CREATE EXTENSION IF NOT EXISTS (pgcrypto|pg_net) WITH SCHEMA extensions;\s*$/gim, '');
    try {
      await db.exec(sql);
    } catch (error) {
      throw new Error(`${file}: ${error.message} (SQLSTATE ${error.code}) ${error.where ?? ''}`);
    }
  for (const table of ['auth.users', 'schools', 'profiles', 'user_roles', studentTable, 'teachers', 'grade_records', 'attendance_records']) {
    const { rows } = await db.query('select count(*)::int as total from ' + table);
    assert.equal(rows[0].total, 0, 'Fresh install must not seed ' + table);
  }
  }

}
