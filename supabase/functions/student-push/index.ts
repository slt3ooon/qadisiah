import { createClient } from 'npm:@supabase/supabase-js@2.94.0'
import webpush from 'npm:web-push@3.6.7'
import { schoolStudentTable } from '../_shared/school-project.ts'

const studentTable = schoolStudentTable(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SCHOOL_STUDENT_TABLE') === 'khofi_students')

const jsonHeaders = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-push-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders })
}

function configured() {
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const publicKey = Deno.env.get('PUSH_VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('PUSH_VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('PUSH_VAPID_SUBJECT')
  if (!url || !serviceKey || !publicKey || !privateKey || !subject) return null
  return { url, serviceKey, publicKey, privateKey, subject }
}

type SavedSubscription = {
  endpoint: string
  p256dh: string
  auth_key: string
}

function isTrustedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint)
    const host = url.hostname.toLowerCase()
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && (
      host === 'fcm.googleapis.com' ||
      host === 'updates.push.services.mozilla.com' ||
      host.endsWith('.push.apple.com') ||
      host.endsWith('.notify.windows.com')
    )
  } catch {
    return false
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: jsonHeaders })
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)

  const settings = configured()
  if (!settings) return reply({ error: 'Push is not configured' }, 503)

  let body: Record<string, unknown>
  try {
    body = await req.json()
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid body')
  } catch {
    return reply({ error: 'Invalid JSON' }, 400)
  }

  const admin = createClient(settings.url, settings.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  if (body.action === 'dispatch') {
    const expectedSecret = Deno.env.get('PUSH_WEBHOOK_SECRET')
    if (!expectedSecret || req.headers.get('x-push-webhook-secret') !== expectedSecret) {
      return reply({ error: 'Unauthorized' }, 401)
    }
    if (typeof body.notification_id !== 'string') return reply({ error: 'Missing notification id' }, 400)

    const { data: notification, error: notificationError } = await admin
      .from('notifications').select('id, student_id, type').eq('id', body.notification_id).maybeSingle()
    if (notificationError) return reply({ error: 'Could not read notification' }, 500)
    if (!notification || !['grade_change', 'ticket'].includes(notification.type)) return reply({ sent: 0 })

    const { data: student, error: studentError } = await admin
      .from(studentTable).select('user_id').eq('id', notification.student_id).maybeSingle()
    if (studentError) return reply({ error: 'Could not read student' }, 500)
    if (!student?.user_id) return reply({ sent: 0 })

    const { data: subscriptions, error: subscriptionError } = await admin
      .from('push_subscriptions').select('endpoint, p256dh, auth_key').eq('user_id', student.user_id)
    if (subscriptionError) return reply({ error: 'Could not read subscriptions' }, 500)
    if (!subscriptions?.length) return reply({ sent: 0 })

    webpush.setVapidDetails(settings.subject, settings.publicKey, settings.privateKey)
    // Keep grades and notes out of the lock-screen preview; details remain in the signed-in app.
    const payload = JSON.stringify({
      id: notification.id,
      title: notification.type === 'ticket' ? 'ملاحظة جديدة في كشوفي' : 'تحديث درجة في كشوفي',
      body: 'افتح كشوفي لعرض التفاصيل.',
      url: '/student-dashboard-new?tab=announcements',
    })
    const results = await Promise.allSettled((subscriptions as SavedSubscription[]).map(async (entry) => {
      try {
        await webpush.sendNotification({
          endpoint: entry.endpoint,
          keys: { p256dh: entry.p256dh, auth: entry.auth_key },
        }, payload, { TTL: 7 * 24 * 60 * 60, urgency: 'high' })
        return true
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          await admin.from('push_subscriptions').delete().eq('endpoint', entry.endpoint)
          return false
        }
        throw error
      }
    }))
    const sent = results.filter(result => result.status === 'fulfilled' && result.value).length
    const failed = results.filter(result => result.status === 'rejected').length
    if (failed) console.error('Push delivery failed for', failed, 'subscription(s)')
    return reply({ sent, failed }, failed ? 502 : 200)
  }

  const authorization = req.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return reply({ error: 'Sign in required' }, 401)
  const { data: authData, error: authError } = await admin.auth.getUser(authorization.slice(7))
  if (authError || !authData.user) return reply({ error: 'Sign in required' }, 401)
  const userId = authData.user.id
  const { data: student, error: studentError } = await admin
    .from(studentTable).select('id').eq('user_id', userId).maybeSingle()
  if (studentError || !student) return reply({ error: 'Student account required' }, 403)

  if (body.action === 'key') return reply({ publicKey: settings.publicKey })

  const subscription = body.subscription as {
    endpoint?: unknown
    keys?: { p256dh?: unknown; auth?: unknown }
  } | undefined
  const endpoint = subscription?.endpoint
  if (typeof endpoint !== 'string' || endpoint.length > 2048 || !isTrustedPushEndpoint(endpoint)) {
    return reply({ error: 'Invalid subscription endpoint' }, 400)
  }

  if (body.action === 'unsubscribe') {
    const { error } = await admin.from('push_subscriptions').delete()
      .eq('endpoint', endpoint).eq('user_id', userId)
    return error ? reply({ error: 'Could not remove subscription' }, 500) : reply({ ok: true })
  }

  if (body.action === 'subscribe') {
    const p256dh = subscription?.keys?.p256dh
    const authKey = subscription?.keys?.auth
    if (typeof p256dh !== 'string' || typeof authKey !== 'string' ||
        p256dh.length > 200 || authKey.length > 200 || !p256dh || !authKey) {
      return reply({ error: 'Invalid subscription keys' }, 400)
    }
    const { error } = await admin.from('push_subscriptions').upsert({
      endpoint, user_id: userId, p256dh, auth_key: authKey, updated_at: new Date().toISOString(),
    }, { onConflict: 'endpoint' })
    return error ? reply({ error: 'Could not save subscription' }, 500) : reply({ ok: true })
  }

  return reply({ error: 'Unknown action' }, 400)
})
