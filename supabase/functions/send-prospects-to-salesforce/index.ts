// Hands prospects to the Zapier webhook that creates Salesforce Leads, then marks them "Sent to SF".
// Signed-in staff only; prospects are read and updated as the caller, so the usual own/team/admin rule applies.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3'
import { SENT_STATUS, alreadySent, buildLeadPayload, type ProspectRow } from './payload.ts'

const Body = z.object({ prospectIds: z.array(z.string().uuid()).min(1).max(50) })

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const COLUMNS =
  'id,user_id,business_name,notes,website,email,business_address,phone_number,owner_name,owner_phone,owner_email,status,priority,rating,review_count,territory'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) return json(401, { error: 'Not signed in' })
    const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: userData, error: userErr } = await caller.auth.getUser()
    if (userErr || !userData?.user) return json(401, { error: 'Not signed in' })
    const { data: staffId } = await caller.rpc('current_user_id')
    if (staffId == null) return json(403, { error: 'Not allowed' })

    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return json(400, { error: 'Invalid request', fields: parsed.error.flatten() })
    const ids = [...new Set(parsed.data.prospectIds)]

    const webhook = Deno.env.get('ZAPIER_SALESFORCE_WEBHOOK_URL')?.trim()
    if (!webhook || !webhook.startsWith('https://hooks.zapier.com/')) {
      return json(500, { error: 'The Salesforce connection is not set up yet' })
    }

    const { data: rows, error: readErr } = await caller.from('prospects').select(COLUMNS).in('id', ids)
    if (readErr) throw readErr
    const prospects = (rows ?? []) as (ProspectRow & { user_id: number })[]

    const staffIds = [...new Set([Number(staffId), ...prospects.map((p) => p.user_id)])]
    const { data: staff } = await caller.from('users').select('id,full_name,email,salesforce_user_id').in('id', staffIds)
    const person = (id: number) => {
      const u = (staff ?? []).find((s) => Number(s.id) === Number(id))
      return { name: u?.full_name ?? null, email: u?.email ?? null, salesforceId: u?.salesforce_user_id ?? null }
    }

    const result = { sent: 0, skipped: 0, failed: ids.length - prospects.length, sentIds: [] as string[], error: null as string | null }
    const sentAt = new Date().toISOString()

    for (const p of prospects) {
      if (alreadySent(p.status)) {
        result.skipped++
        continue
      }
      if (result.error) {
        result.failed++ // Zapier already refused one; don't keep hammering it.
        continue
      }
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildLeadPayload(p, person(Number(staffId)), person(p.user_id), sentAt)),
      }).catch((e) => {
        console.error('Zapier request failed', e)
        return null
      })
      if (!res || !res.ok) {
        const details = res ? await res.text().catch(() => '') : 'network error'
        console.error(`Zapier refused the lead [${res?.status ?? 'n/a'}]: ${details}`)
        result.failed++
        result.error = res?.status === 404 || res?.status === 410
          ? 'Zapier no longer recognises the webhook link'
          : 'Zapier did not accept the lead'
        continue
      }
      await res.body?.cancel()

      const { error: updateErr } = await caller.from('prospects').update({ status: SENT_STATUS }).eq('id', p.id)
      if (updateErr) console.error('Lead sent but status not updated', p.id, updateErr.message)
      result.sent++
      result.sentIds.push(p.id)
    }

    return json(200, result)
  } catch (error) {
    console.error('send-prospects-to-salesforce failed', error)
    return json(500, { error: 'Could not send to Salesforce' })
  }
})
