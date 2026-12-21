
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const migrations = new URL('../supabase/migrations/', import.meta.url);

// Only rewrite relation references. Keep policy labels, notification audiences,
// and JSON fields called "students" compatible with the existing application.
export function useSeparateStudentTable(sql) {
  return sql
    .replace(/\bpublic\s*\.\s*students\b/gi, 'public.khofi_students')
    .replace(/\b(from|join|into|update|references|table)(\s+)students\b/gi, '$1$2public.khofi_students');
}

export function createCoexistingMigrationTransform() {
  const relations = new Set();
  const sequences = new Set();
  return sql => {
    const separate = useSeparateStudentTable(sql);
    for (const [, kind, name] of separate.matchAll(/^\s*create\s+(?:or replace\s+)?(table|view|sequence)\s+(?:if not exists\s+)?public\.([a-z][a-z_0-9]*)\b/gim)) {
      (kind.toLowerCase() === 'sequence' ? sequences : relations).add('public.' + name);
    }
    const scopedGrant = (statement, permissions, group) => {
      const targets = group.toLowerCase() === 'tables' ? relations : sequences;
      return targets.size ? 'grant ' + permissions + ' on ' + [...targets].sort().join(', ') + ' to service_role;' : '';
    };
    return separate.replace(/^grant ([^;]+) on all (tables|sequences) in schema public to service_role;$/gim, scopedGrant);
  };
}

async function prepareMigrations(destination) {
  const target = resolve(destination);
  if (target === resolve(fileURLToPath(migrations))) {
    throw new Error('Generate into a new directory outside the migration history.');
  }
  await mkdir(target, { recursive: false });
  const transform = createCoexistingMigrationTransform();
  for (const file of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
    await writeFile(resolve(target, file), transform(await readFile(new URL(file, migrations), 'utf8')), { flag: 'wx' });
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/prepare-qadisiyah-migrations.mjs <new-output-directory>');
  await prepareMigrations(process.argv[2]);
}
