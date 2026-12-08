// One-time job: gives every existing app user a secure sign-in account.
// Takes no user input beyond the step name and returns only counts, so it is safe to run more than once.
// Deleted after the migration has run.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3'

const Body = z.object({ step: z.enum(['migrate', 'cleanup']) })
const TEST_IDS = [900001, 900002, 900003]

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json(400, { error: parsed.error.flatten().fieldErrors })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  if (parsed.data.step === 'cleanup') {
    const { data: rows } = await admin.from('users').select('id, auth_user_id').in('id', TEST_IDS)
    for (const t of ['prospects', 'territories', 'saved_searches', 'notifications', 'ai_insights', 'user_insights_tracking']) {
      await admin.from(t).delete().in('user_id', TEST_IDS)
    }
    await admin.from('call_notes').delete().in('salesperson_id', TEST_IDS)
    await admin.from('call_tasks').delete().in('assigned_salesperson_id', TEST_IDS)
    await admin.from('accounts').delete().in('assigned_salesperson_id', TEST_IDS)
    await admin.from('users').update({ supervisor_id: null }).in('id', TEST_IDS)
    const { error } = await admin.from('users').delete().in('id', TEST_IDS)
    let removed = 0
    for (const r of rows ?? []) {
      if (r.auth_user_id) {
        const { error: e } = await admin.auth.admin.deleteUser(r.auth_user_id)
        if (!e) removed++
      }
    }
    return json(200, { removed, rowsError: error?.message ?? null })
  }

  const { data: users, error } = await admin.from('users').select('id, email, password').is('auth_user_id', null)
  if (error) return json(500, { error: error.message })

  const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  const byEmail = new Map((list?.users ?? []).map((u) => [u.email?.toLowerCase(), u.id]))

  let created = 0, linked = 0
  const failed: number[] = []
  for (const u of users ?? []) {
    const email = String(u.email).trim().toLowerCase()
    let authId = byEmail.get(email) ?? null
    if (authId) {
      const { error: e } = await admin.auth.admin.updateUserById(authId, { password: u.password, email_confirm: true })
      if (e) { failed.push(u.id); continue }
      linked++
    } else {
      const { data: c, error: e } = await admin.auth.admin.createUser({ email, password: u.password, email_confirm: true })
      if (e || !c?.user) { failed.push(u.id); continue }
      authId = c.user.id
      created++
    }
    const { error: upErr } = await admin.from('users').update({ auth_user_id: authId }).eq('id', u.id)
    if (upErr) failed.push(u.id)
  }
  return json(200, { total: users?.length ?? 0, created, linked, failed })
})
