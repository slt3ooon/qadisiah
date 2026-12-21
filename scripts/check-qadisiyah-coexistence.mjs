
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { loadKashoufiSchema } from './fixtures/kashoufi-schema.mjs';
import { createCoexistingMigrationTransform } from './prepare-qadisiyah-migrations.mjs';

const db = new PGlite();
try {
  await db.exec("create table public.students(username text primary key, cls text not null, name text not null); insert into public.students values ('fixture1','G-1-1','طالب من القادسية');");
  await loadKashoufiSchema(db, {transform: createCoexistingMigrationTransform(), studentTable: 'khofi_students'});

  const sql = async (statement, values = []) => (await db.query(statement, values)).rows;
  assert.deepEqual(await sql('select username, cls from public.students'), [{username: 'fixture1', cls: 'G-1-1'}]);
  const [{legacyGranted, mergedGranted}] = await sql(`
    select has_table_privilege('service_role', 'public.students', 'select') as "legacyGranted",
           has_table_privilege('service_role', 'public.khofi_students', 'select') as "mergedGranted"
  `);
  assert.equal(legacyGranted, false);
  assert.equal(mergedGranted, true);
  const [{id: school}] = await sql("insert into public.schools(name, code) values ('متوسطة القادسية','QADISIYAH') returning id");
  await sql("insert into public.school_live_settings(school_id,brand) values ($1,'qadisiyah')", [school]);
  const [{id: user}] = await sql('insert into auth.users(id) values(gen_random_uuid()) returning id');
  const [{id: student}] = await sql("insert into public.khofi_students(school_id,user_id,full_name,grade,class,national_id) values ($1,$2,'طالب المدموج','الأول المتوسط','1','fixture') returning id", [school,user]);
  await sql("insert into public.user_roles(user_id,school_id,role) values ($1,$2,'student')", [user,school]);
  await db.exec('set role authenticated');
  await sql("select set_config('test.uid',$1,false)",[user]);
  const [{profile}] = await sql('select public.school_live_profile() as profile');
  assert.equal(profile.studentId, student);
  assert.equal(profile.brand, 'qadisiyah');
  assert.equal(profile.role, 'student');
  assert.deepEqual(await sql('select id from public.khofi_students'), [{id: student}]);
  await db.exec('reset role');
  assert.deepEqual(await sql('select username,cls from public.students'), [{username: 'fixture1',cls: 'G-1-1'}]);
  console.log('Both student tables coexist and the merged student resolves through the school RPC.');
} finally {
  await db.close();
}
