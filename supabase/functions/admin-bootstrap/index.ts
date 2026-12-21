const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Remote bootstrap was deliberately retired. Platform administrators must now be
// provisioned through a trusted Supabase administration workflow, never an HTTP action.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  return new Response(JSON.stringify({
    error: 'تم إيقاف مسار تهيئة المشرف. استخدم إجراء الإدارة الموثوق.',
    code: 'ADMIN_BOOTSTRAP_RETIRED',
  }), {
    status: 410,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
