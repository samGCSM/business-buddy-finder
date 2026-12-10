// Free email lookup on a business's own website, plus the guards around fetching a
// URL that started life in the browser. No Deno-only APIs here so the rules stay testable.

export type Page = { url: string; html: string }
export type FetchPage = (url: string) => Promise<Page | null>
export type SiteEmail = { email: string; source: 'website' | 'ai'; ownerMatch: boolean }

type Candidate = { email: string; mailto: boolean }

const EMAIL = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi
const VALID_EMAIL = /^[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/

// Profiles and directories are not the business's own site.
const SKIP_HOSTS = ['facebook.com', 'instagram.com', 'linkedin.com', 'twitter.com', 'x.com', 'youtube.com', 'tiktok.com',
  'yelp.com', 'google.com', 'nextdoor.com', 'angi.com', 'homeadvisor.com', 'bbb.org', 'houzz.com', 'thumbtack.com',
  'yellowpages.com', 'pinterest.com', 'mapquest.com']
const FREE_MAIL = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'aol.com', 'icloud.com', 'me.com', 'msn.com',
  'live.com', 'ymail.com', 'comcast.net', 'att.net', 'bellsouth.net', 'verizon.net', 'cox.net', 'charter.net',
  'sbcglobal.net', 'protonmail.com', 'proton.me']
const JUNK_DOMAINS = ['example.com', 'example.org', 'domain.com', 'email.com', 'yourdomain.com', 'mysite.com', 'website.com',
  'company.com', 'test.com', 'sentry.io', 'wixpress.com', 'wix.com', 'godaddy.com', 'squarespace.com', 'wordpress.com',
  'wordpress.org', 'weebly.com', 'shopify.com', 'schema.org', 'w3.org', 'googleapis.com', 'google.com', 'gstatic.com',
  'cloudflare.com', 'jquery.com', 'facebook.com', 'sentry-next.wixpress.com', 'doe.com', 'address.com']
const JUNK_LOCAL = /^(no-?reply|do-?not-?reply|postmaster|mailer-daemon|abuse|webmaster|hostmaster|privacy|unsubscribe|bounce|your-?(name|email)?|name|user(name)?|email|you|someone|john\.?doe|jane\.?doe|first\.?last)$/
const ASSET_TLD = /\.(png|jpe?g|gif|svg|webp|avif|ico|css|js|json|woff2?|ttf|mp4|pdf)$/
const ROLE_LOCAL = /^(info|contact|contactus|office|sales|hello|admin|estimates?|service|support|team|mail|inquir(y|ies)|quotes?)$/
const WRONG_DESK = /^(careers?|jobs?|hr|recruiting|billing|accounting|invoices?|ap|ar|press|media|legal|marketing)$/

const bare = (host: string) => host.toLowerCase().replace(/^www\./, '')
const underHost = (host: string, parent: string) => host === parent || host.endsWith(`.${parent}`)
/** The name part of a host: "smithroofing" for "www.smithroofing.com". */
const label = (host: string) => bare(host).split('.').slice(-2)[0] ?? ''

function sharesName(a: string, b: string, min = 5): boolean {
  for (let i = 0; i + min <= a.length; i++) if (b.includes(a.slice(i, i + min))) return true
  return false
}

export function isSkippedHost(host: string): boolean {
  return SKIP_HOSTS.some((h) => underHost(bare(host), h))
}

/** Hosts that can only be internal are refused before any request is made. */
export function isPublicHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '')
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)) return false // no dot, or an IPv6 literal
  if (/^[0-9.]+$/.test(h) || /^0x/.test(h)) return false // IPv4 literal
  return !/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|example|invalid|onion)$/.test(h)
}

export function isPrivateAddress(ip: string): boolean {
  const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  const v4 = mapped ? mapped[1] : ip
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) {
    const [a, b] = v4.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19))
  }
  const v6 = ip.toLowerCase()
  return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith('::ffff:')
}

type FetcherDeps = {
  fetch: (url: string, init: RequestInit) => Promise<Response>
  /** Returns the addresses a host points at; an empty list or an error refuses the fetch. */
  resolve?: (host: string) => Promise<string[]>
  timeoutMs?: number
  maxBytes?: number
}

/** Fetches one HTML page. Every hop, redirects included, must be a public http(s) address. */
export function createPageFetcher({ fetch, resolve, timeoutMs = 5000, maxBytes = 400_000 }: FetcherDeps): FetchPage {
  return async (start) => {
    let url = start
    for (let hop = 0; hop < 4; hop++) {
      let target: URL
      try { target = new URL(url) } catch { return null }
      if (!['http:', 'https:'].includes(target.protocol) || target.port || target.username) return null
      if (!isPublicHost(target.hostname)) return null
      if (resolve) {
        // Fails closed: a host that cannot be checked is not fetched.
        const addresses = await resolve(target.hostname).catch(() => [] as string[])
        if (addresses.length === 0 || addresses.some(isPrivateAddress)) return null
      }
      let res: Response
      try {
        res = await fetch(target.href, {
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs),
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BusinessBuddyContactFinder/1.0)', Accept: 'text/html,application/xhtml+xml' },
        })
      } catch { return null }
      if (res.status >= 300 && res.status < 400) {
        const next = res.headers.get('location')
        await res.body?.cancel().catch(() => {})
        if (!next) return null
        try { url = new URL(next, target).href } catch { return null }
        continue
      }
      const type = res.headers.get('content-type') ?? ''
      if (!res.ok || (type && !/html|text\/plain/i.test(type))) {
        await res.body?.cancel().catch(() => {})
        return null
      }
      return { url: target.href, html: await readCapped(res, maxBytes) }
    }
    return null
  }
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, maxBytes)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let out = ''
  let size = 0
  try {
    while (size < maxBytes) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      out += decoder.decode(value, { stream: true })
    }
  } catch { /* keep what arrived */ }
  await reader.cancel().catch(() => {})
  return out
}

const ENTITIES: Record<string, string> = { amp: '&', commat: '@', period: '.', nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", hyphen: '-', dash: '-' }
const decodeEntities = (s: string) =>
  s.replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16) || 32))
    .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d) || 32))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)

/** Cloudflare hides addresses as hex XOR-ed with the first byte. */
export function decodeCloudflareEmail(hex: string): string | null {
  if (!/^([0-9a-f]{2}){2,}$/i.test(hex)) return null
  const key = parseInt(hex.slice(0, 2), 16)
  let out = ''
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key)
  return out
}

/** Visible page text, without scripts, styles or tags. */
export function pageText(html: string): string {
  return decodeEntities(
    html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ').trim()
}

export function extractEmails(html: string): Candidate[] {
  const found = new Map<string, Candidate>()
  const add = (raw: string | null | undefined, mailto: boolean) => {
    const email = (raw ?? '').trim().toLowerCase().replace(/^[.\-_]+|[.\-_]+$/g, '')
    if (!VALID_EMAIL.test(email) || isJunkEmail(email)) return
    const seen = found.get(email)
    if (seen) seen.mailto ||= mailto
    else found.set(email, { email, mailto })
  }

  for (const m of html.matchAll(/data-cfemail=["']([0-9a-f]+)["']/gi)) add(decodeCloudflareEmail(m[1]), true)
  for (const m of html.matchAll(/email-protection#([0-9a-f]+)/gi)) add(decodeCloudflareEmail(m[1]), true)
  for (const m of html.matchAll(/mailto:([^"'?#>\s]+)/gi)) {
    let value = decodeEntities(m[1])
    try { value = decodeURIComponent(value) } catch { /* keep as written */ }
    for (const part of value.split(/[,;]/)) add(part, true)
  }
  // Structured data sits inside <script>, which the visible text drops.
  for (const m of html.matchAll(/"email"\s*:\s*"(?:mailto:)?([^"]+)"/gi)) add(m[1], false)

  const text = pageText(html)
  for (const m of text.matchAll(EMAIL)) add(m[0], false)
  // "name [at] company [dot] com", "name(at)company.com", "name at company dot com"
  const dot = String.raw`(?:\s*[\[({]\s*dot\s*[\])}]\s*|\s+dot\s+|\.)`
  const at = String.raw`(?:\s*[\[({]\s*at\s*[\])}]\s*|\s+at\s+)`
  const spelled = new RegExp(String.raw`([a-z0-9][a-z0-9._%+-]*)${at}([a-z0-9-]+(?:${dot}[a-z0-9-]+)+)`, 'gi')
  for (const m of text.matchAll(spelled)) {
    // Plain words such as "look at example.com" are not an address unless a marker was used.
    const marked = /[\[({]\s*(at|dot)\s*[\])}]|\sdot\s/i.test(m[0])
    if (marked) add(`${m[1]}@${m[2].replace(new RegExp(dot, 'gi'), '.')}`, false)
  }
  return [...found.values()]
}

export function isJunkEmail(email: string): boolean {
  const [local, domain] = email.toLowerCase().split('@')
  if (!local || !domain) return true
  if (ASSET_TLD.test(domain) || /\d+x\d*$/.test(local)) return true // image@2x.png style file names
  if (JUNK_DOMAINS.some((d) => underHost(domain, d))) return true
  if (JUNK_LOCAL.test(local)) return true
  return /^[0-9a-f]{20,}$/.test(local) // tracking ids
}

/** True when the mailbox is the owner's own: a whole name part ("pat.lee", "lee") or a usual joined form ("patlee", "plee"). */
export function ownerMatches(local: string, ownerName?: string | null): boolean {
  if (ROLE_LOCAL.test(local) || WRONG_DESK.test(local)) return false
  const names = (ownerName ?? '').toLowerCase().split(/[^a-z]+/).filter((part) => part.length >= 3)
  if (names.length === 0) return false
  const tokens = local.split(/[^a-z]+/).filter(Boolean)
  if (tokens.some((token) => names.includes(token))) return true
  const first = names[0]
  const last = names[names.length - 1]
  if (first === last) return false
  const joined = tokens.join('')
  return [first + last, last + first, first[0] + last, first + last[0]].includes(joined)
}

/**
 * An address is only trusted when it belongs to the site, to a free mail provider, or to a
 * domain that clearly shares the business's name; anything else is usually the web designer.
 */
export function isPlausibleFor(email: string, siteHost: string): boolean {
  const domain = email.split('@')[1] ?? ''
  const site = bare(siteHost)
  if (underHost(domain, site) || underHost(site, domain)) return true
  if (FREE_MAIL.includes(domain)) return true
  return sharesName(label(domain), label(site))
}

export function pickBestEmail(candidates: Candidate[], siteHost: string, ownerName?: string | null) {
  const site = bare(siteHost)
  const scored = candidates
    .filter((c) => !isJunkEmail(c.email) && isPlausibleFor(c.email, site))
    .map((c) => {
      const [local, domain] = c.email.split('@')
      const ownerMatch = ownerMatches(local, ownerName)
      const own = underHost(domain, site) || underHost(site, domain)
      const score = (own ? 100 : FREE_MAIL.includes(domain) ? 40 : 60) + (ownerMatch ? 30 : 0) +
        (ROLE_LOCAL.test(local) ? 20 : 0) + (c.mailto ? 15 : 0) - (WRONG_DESK.test(local) ? 50 : 0)
      return { email: c.email, ownerMatch, score }
    })
    .sort((a, b) => b.score - a.score)
  return scored[0] ?? null
}

/** Same-site contact pages linked from the homepage, else the usual addresses. */
export function contactPageUrls(home: Page): string[] {
  const base = new URL(home.url)
  const urls: string[] = []
  for (const m of home.html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi)) {
    if (!/contact|get-?in-?touch|reach-?us/i.test(m[1]) || /^(mailto|tel|javascript):/i.test(m[1])) continue
    try {
      const url = new URL(decodeEntities(m[1]), base)
      if (bare(url.hostname) === bare(base.hostname) && url.pathname !== base.pathname && !urls.includes(url.href)) urls.push(url.href)
    } catch { /* not a link */ }
  }
  if (urls.length === 0) urls.push(new URL('/contact', base).href, new URL('/contact-us', base).href)
  return urls.slice(0, 2)
}

/** The few lines around anything that looks like contact details, for the AI check. */
export function contactSnippet(text: string, limit = 3000): string {
  const windows: [number, number][] = []
  for (const m of text.matchAll(/e-?mail|[\[({]\s*at\s*[\])}]|@|\sdot\s/gi)) {
    const from = Math.max(0, m.index! - 250)
    const to = Math.min(text.length, m.index! + 250)
    const last = windows[windows.length - 1]
    if (last && from <= last[1]) last[1] = to
    else windows.push([from, to])
  }
  return windows.map(([a, b]) => text.slice(a, b)).join(' … ').slice(0, limit)
}

/** An AI answer counts only when it is a real address whose parts are written on the page. */
export function acceptAiEmail(answer: string | null | undefined, text: string, siteHost: string): string | null {
  const email = (answer ?? '').toLowerCase().match(EMAIL)?.[0]
  if (!email || !VALID_EMAIL.test(email) || isJunkEmail(email) || !isPlausibleFor(email, siteHost)) return null
  const [local, domain] = email.split('@')
  // The whole domain, ending included, must be on the page once spelled-out dots are read as dots.
  const page = text.toLowerCase().replace(/\s*[\[({]\s*dot\s*[\])}]\s*|\s+dot\s+/g, '.').replace(/\s*\.\s*/g, '.')
  return page.includes(local) && page.includes(domain) ? email : null
}

type ScanOptions = {
  fetchPage: FetchPage
  ownerName?: string | null
  /** Paid last resort; only called when pages loaded but held no readable address. */
  askAi?: (snippet: string) => Promise<string | null>
  budgetMs?: number
}

export async function scanWebsite(domain: string, { fetchPage, ownerName, askAi, budgetMs = 12_000 }: ScanOptions): Promise<SiteEmail | null> {
  const host = bare(domain)
  if (!isPublicHost(host) || isSkippedHost(host)) return null

  // One slow site must not hold up a bulk run.
  const deadline = Date.now() + budgetMs
  let home: Page | null = null
  for (const url of [`https://${host}/`, `https://www.${host}/`, `http://${host}/`, `http://www.${host}/`]) {
    if (Date.now() > deadline) break
    home = await fetchPage(url)
    if (home) break
  }
  if (!home) return null

  const texts: string[] = []
  const check = (page: Page) => {
    texts.push(pageText(page.html))
    return pickBestEmail(extractEmails(page.html), host, ownerName)
  }
  let best = check(home)
  if (!best) {
    for (const url of contactPageUrls(home)) {
      if (Date.now() > deadline) break
      const page = await fetchPage(url)
      if (!page) continue
      best = check(page)
      if (best) break
    }
  }
  if (best) return { email: best.email, source: 'website', ownerMatch: best.ownerMatch }

  if (!askAi) return null
  const text = texts.join(' ')
  const snippet = contactSnippet(text)
  if (!snippet) return null
  const email = acceptAiEmail(await askAi(snippet).catch(() => null), text, host)
  if (!email) return null
  return { email, source: 'ai', ownerMatch: ownerMatches(email.split('@')[0], ownerName) }
}
