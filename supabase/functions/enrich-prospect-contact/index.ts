// Finds a business's owner or best direct contact (name, email, mobile) through LeadOcean,
// then falls back to the business's own website (free), then a small AI read of that page.
// Signed-in staff only: every lookup spends LeadOcean records.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3'
import { enrichSelectedPerson, withWebsiteEmail } from './enrichment.ts'
import { createPageFetcher, scanWebsite } from './websiteScanner.ts'
import { askAiForEmail } from './ai.ts'

const API = 'https://api.leadocean.io'
// LeadOcean labels levels loosely ("Owner", "C-Team", "c_suite"), so rank by pattern.
const SENIORITY_ORDER = [/owner/, /found/, /^c[-_ ]|chief/, /partner/, /vp|vice/, /head/, /director/, /manager/]
const SEARCH_LIMIT = 3 // each row returned is billed

const Body = z
  .object({
    domain: z.string().trim().toLowerCase().max(253).regex(/^[a-z0-9.-]+\.[a-z]{2,}$/).optional(),
    companyName: z.string().trim().min(2).max(200).optional(),
    // Owner already on the prospect: used to recognise their address on the website.
    ownerName: z.string().trim().max(200).optional(),
    // The owner and their cell are already known, so only an email is wanted: no person lookup is billed.
    skipPerson: z.boolean().optional(),
  })
  .refine((b) => b.domain || b.companyName, { message: 'domain or companyName is required' })

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

class LeadOceanError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function leadOcean(path: string, params: Record<string, string>, key: string) {
  const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, { headers: { 'x-api-key': key } })
  if (res.status === 404) return null
  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success) {
    throw new LeadOceanError(res.status, payload?.error?.message || `LeadOcean request failed (${res.status})`)
  }
  return payload
}

const fetchPage = createPageFetcher({
  fetch: (url, init) => fetch(url, init),
  resolve: async (host) => {
    const lookups = await Promise.allSettled([Deno.resolveDns(host, 'A'), Deno.resolveDns(host, 'AAAA')])
    const addresses = lookups.flatMap((l) => (l.status === 'fulfilled' ? l.value : []))
    if (addresses.length === 0) {
      const reason = lookups.map((l) => (l.status === 'rejected' ? (l.reason?.name ?? 'error') : 'empty')).join(',')
      console.warn('Website not scanned: address check failed', host, reason)
    }
    return addresses
  },
})

async function askAi(snippet: string): Promise<string | null> {
  try {
    return await askAiForEmail(snippet)
  } catch (error) {
    // The AI read is a bonus: a failure must not lose what LeadOcean already found.
    console.error('AI email read failed', error instanceof Error ? `${error.name}: ${error.message}` : error)
    return null
  }
}

// deno-lint-ignore no-explicit-any
type Row = any

const personId = (r: Row): string | null => {
  const id = r?.meta?.source_ids?.person_id ?? r?.person_id
  return id == null ? null : String(id)
}
const seniorityOf = (r: Row): string =>
  r?.contact_data?.contact_current_experiences?.[0]?.job_seniority?.job_level ??
  r?.job_seniority?.job_level ?? r?.seniority ?? ''

function pickBest(rows: Row[]): Row | null {
  const scored = rows
    .filter((r) => personId(r))
    .map((r) => {
      const level = String(seniorityOf(r)).toLowerCase()
      const rank = SENIORITY_ORDER.findIndex((re) => re.test(level))
      const reachable = (r?.contact_data?.has_email ? 2 : 0) + (r?.contact_data?.has_phone ? 1 : 0)
      return { r, rank: rank === -1 ? SENIORITY_ORDER.length : rank, reachable }
    })
  // Someone we can actually reach beats a more senior person with no contact details.
  scored.sort((a, b) => b.reachable - a.reachable || a.rank - b.rank)
  return scored[0]?.r ?? null
}

async function findPerson(domain: string | undefined, companyName: string | undefined, key: string) {
  const who: Record<string, string>[] = []
  if (domain) who.push({ domain })
  // Name-only matches must be exact and in the US, or common names pull in the wrong company.
  if (companyName) who.push({ companyName: `[${companyName}]`, country: 'US' })

  for (const filter of who) {
    for (const seniority of ['owner,founder,c_suite,partner', '']) {
      const params: Record<string, string> = { ...filter, limit: String(SEARCH_LIMIT), slim: 'true' }
      if (seniority) params.seniority = seniority
      const res = await leadOcean('/v1/people/search', params, key)
      const best = pickBest(Array.isArray(res?.data) ? res.data : [])
      if (best) return best
    }
  }
  return null
}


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
    const { domain, companyName, ownerName, skipPerson } = parsed.data

    const key = Deno.env.get('LEADOCEAN_API_KEY')
    if (!key) return json(500, { error: 'LeadOcean is not set up yet' })

    const normalizedDomain = domain?.replace(/^www\./, '')
    // Without a website there is nothing free to fall back on, so the person lookup still runs.
    const row = skipPerson && normalizedDomain ? null : await findPerson(normalizedDomain, companyName, key)
    const found = await enrichSelectedPerson(row, normalizedDomain, (path, params) => leadOcean(path, params, key))
    const scan = normalizedDomain
      ? (owner: string | null) => scanWebsite(normalizedDomain, { fetchPage, ownerName: owner, askAi })
      : null
    const result = await withWebsiteEmail(found, scan, ownerName)
    console.log('enrich-prospect-contact', JSON.stringify({ emailSource: result.emailSource ?? 'none', person: Boolean(row) }))
    return json(200, result)
  } catch (error) {
    if (error instanceof LeadOceanError) {
      console.error('LeadOcean error', error.status, error.message)
      const message = error.status === 402
        ? 'Your LeadOcean records are used up'
        : error.status === 429
          ? 'LeadOcean is busy, try again in a minute'
          : error.status === 401 || error.status === 403
            ? 'LeadOcean rejected the API key'
            : 'LeadOcean lookup failed'
      return json(502, { error: message, code: error.status })
    }
    console.error('enrich-prospect-contact failed', error)
    return json(500, { error: 'Lookup failed' })
  }
})
