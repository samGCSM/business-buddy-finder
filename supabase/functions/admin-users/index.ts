// User management that needs elevated rights: creating accounts, setting passwords,
// changing roles and deleting users. The caller's rights are checked with the caller's own session.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3'

const Body = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    email: z.string().trim().toLowerCase().email().max(255),
    password: z.string().min(6).max(72),
    full_name: z.string().trim().max(120).optional(),
  }),
  z.object({ action: z.literal('set_password'), user_id: z.number().int(), password: z.string().min(6).max(72) }),
  z.object({
    action: z.literal('update'),
    user_id: z.number().int(),
    type: z.enum(['admin', 'supervisor', 'user']).optional(),
    supervisor_id: z.number().int().nullable().optional(),
    full_name: z.string().trim().max(120).optional(),
    // Salesforce User ID (starts with 005, 15 or 18 characters); null clears it.
    salesforce_user_id: z
      .string()
      .trim()
      .regex(/^005[A-Za-z0-9]{12}(?:[A-Za-z0-9]{3})?$/, 'Enter a Salesforce User ID: 15 or 18 characters starting with 005')
      .nullable()
      .optional(),
  }),
  z.object({ action: z.literal('delete'), user_id: z.number().int(), reassign_to_id: z.number().int().nullable() }),
])

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) return json(401, { error: 'Not signed in' })

    const url = Deno.env.get('SUPABASE_URL')!
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: userData, error: userErr } = await caller.auth.getUser()
    if (userErr || !userData?.user) return json(401, { error: 'Not signed in' })

    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return json(400, { error: 'Invalid request', fields: parsed.error.flatten().fieldErrors })
    const body = parsed.data

    // Rights are decided by the database, using the caller's own session.
    const { data: isAdmin, error: adminErr } = await caller.rpc('is_app_admin')
    if (adminErr) return json(403, { error: 'Not allowed' })
    const { data: callerId } = await caller.rpc('current_user_id')

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    if (body.action === 'update' && !isAdmin) {
      // Supervisors may only rename people on their own team.
      const { data: canAccess } = await caller.rpc('can_access_user', { _target: body.user_id })
      if (!canAccess || body.type !== undefined || body.supervisor_id !== undefined || body.salesforce_user_id !== undefined) {
        return json(403, { error: 'Not allowed' })
      }
    } else if (!isAdmin) {
      return json(403, { error: 'Not allowed' })
    }

    if (body.action === 'create') {
      const { data: existing } = await admin.from('users').select('id').ilike('email', body.email).maybeSingle()
      if (existing) return json(409, { error: 'A user with this email already exists' })

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email: body.email,
        password: body.password,
        email_confirm: true,
      })
      if (createErr || !created?.user) return json(400, { error: createErr?.message ?? 'Could not create account' })

      const { data: maxRow } = await admin.from('users').select('id').order('id', { ascending: false }).limit(1).maybeSingle()
      const { data: row, error: rowErr } = await admin
        .from('users')
        .insert({
          id: (maxRow?.id ?? 0) + 1,
          email: body.email,
          full_name: body.full_name || null,
          type: 'user',
          role: 'user',
          totalSearches: 0,
          savedSearches: 0,
          auth_user_id: created.user.id,
        })
        .select('id, email, type, full_name, lastLogin, totalSearches, savedSearches, supervisor_id, role, created_at')
        .single()
      if (rowErr) {
        await admin.auth.admin.deleteUser(created.user.id)
        return json(500, { error: 'Could not save the user' })
      }
      return json(200, { user: row })
    }

    const { data: target } = await admin.from('users').select('id, auth_user_id, type').eq('id', body.user_id).maybeSingle()
    if (!target) return json(404, { error: 'User not found' })

    if (body.action === 'set_password') {
      if (!target.auth_user_id) return json(400, { error: 'This user has no sign-in account' })
      const { error } = await admin.auth.admin.updateUserById(target.auth_user_id, { password: body.password })
      if (error) return json(400, { error: error.message })
      return json(200, { ok: true })
    }

    if (body.action === 'update') {
      const patch: Record<string, unknown> = {}
      if (body.full_name !== undefined) patch.full_name = body.full_name
      if (body.type !== undefined) patch.type = body.type
      if (body.salesforce_user_id !== undefined) patch.salesforce_user_id = body.salesforce_user_id
      if (body.supervisor_id !== undefined) {
        if (body.supervisor_id === body.user_id) return json(400, { error: 'A user cannot supervise themselves' })
        patch.supervisor_id = body.supervisor_id
      }
      if (Object.keys(patch).length === 0) return json(400, { error: 'Nothing to update' })
      const { error } = await admin.from('users').update(patch).eq('id', body.user_id)
      if (error) return json(500, { error: 'Could not update the user' })
      return json(200, { ok: true })
    }

    // delete
    if (body.user_id === callerId) return json(400, { error: 'You cannot delete your own account' })
    const to = body.reassign_to_id
    if (to === body.user_id) return json(400, { error: 'Pick a different person to receive the prospects' })
    if (to !== null) {
      const { data: recipient } = await admin.from('users').select('id').eq('id', to).maybeSingle()
      if (!recipient) return json(400, { error: 'The person receiving the prospects was not found' })
    }
    const { count } = await admin.from('prospects').select('id', { count: 'exact', head: true }).eq('user_id', body.user_id)
    if ((count ?? 0) > 0 && to === null) {
      return json(400, { error: 'Prospects must be reassigned before this user can be deleted' })
    }

    const steps = [
      to !== null ? admin.from('prospects').update({ user_id: to }).eq('user_id', body.user_id) : null,
      admin.from('accounts').update({ assigned_salesperson_id: to }).eq('assigned_salesperson_id', body.user_id),
      admin.from('call_tasks').update({ assigned_salesperson_id: to }).eq('assigned_salesperson_id', body.user_id),
      admin.from('call_notes').update({ salesperson_id: to }).eq('salesperson_id', body.user_id),
      admin.from('import_batches').update({ uploaded_by: null }).eq('uploaded_by', body.user_id),
      admin.from('users').update({ supervisor_id: null }).eq('supervisor_id', body.user_id),
      admin.from('territories').delete().eq('user_id', body.user_id),
      admin.from('saved_searches').delete().eq('user_id', body.user_id),
      admin.from('notifications').delete().eq('user_id', body.user_id),
      admin.from('ai_insights').delete().eq('user_id', body.user_id),
      admin.from('user_insights_tracking').delete().eq('user_id', body.user_id),
    ]
    for (const step of steps) {
      if (!step) continue
      const { error } = await step
      if (error) {
        console.error('delete user step failed', error.message)
        return json(500, { error: 'Could not delete the user' })
      }
    }
    const { error: delErr } = await admin.from('users').delete().eq('id', body.user_id)
    if (delErr) {
      console.error('delete user failed', delErr.message)
      return json(500, { error: 'Could not delete the user' })
    }
    if (target.auth_user_id) await admin.auth.admin.deleteUser(target.auth_user_id)
    return json(200, { ok: true })
  } catch (e) {
    console.error('admin-users error', e)
    return json(500, { error: 'Something went wrong' })
  }
})
