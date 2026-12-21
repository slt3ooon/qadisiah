export const mergedQadisiyahProject = 'omhmexgifallufywekac';
export const originalQadisiyahProject = 'gktdejowfezqmgeuvugr';

export function isQadisiyahProjectId(project: string) {
  return project === mergedQadisiyahProject || project === originalQadisiyahProject;
}

export function schoolStudentTable(url: string, separate?: boolean) {
  const original = url.replace(/\/$/,'') === 'https://' + originalQadisiyahProject + '.supabase.co';
  return separate || original ? 'khofi_students' : 'students';
}
