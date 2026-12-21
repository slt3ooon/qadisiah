import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// The original school remains authoritative for the first password check.
// This is its publishable key. Legacy sessions never leave the server.
const sourceUrl = 'https://gktdejowfezqmgeuvugr.supabase.co'
const sourceKey = 'sb_publishable_qxXBhd_GbAJ66HB8UbBupA_V_9L9haP'

function originalSchool() {
  return createClient(sourceUrl, sourceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export async function checkLegacyStudent(username: string, password: string) {
  const { data, error } = await originalSchool().rpc('student_login', {
    p_username: username,
    p_pass: password,
  })
  if (error) throw new Error('LEGACY_STUDENT_LOGIN_UNAVAILABLE')
  return {
    valid: data?.ok === true && data?.student?.username === username,
    mustChange: data?.must_change === true,
  }
}

export async function checkLegacyStaff(handle: string, pin: string, newPin?: string) {
  const { data, error } = newPin
    ? await originalSchool().rpc('staff_activate', { p_staff: handle, p_initial: pin, p_new_pin: newPin })
    : await originalSchool().rpc('staff_login', { p_staff: handle, p_pin: pin })
  if (error) throw new Error('LEGACY_STAFF_LOGIN_UNAVAILABLE')
  return { valid: data?.ok === true, principal: data?.principal === true, activate: data?.error === 'not_activated' }
}
