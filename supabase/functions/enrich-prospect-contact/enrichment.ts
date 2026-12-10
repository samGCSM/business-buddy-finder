// Lookup orchestration is independent of the handler so billing and fallback rules can be tested.
type Row = any;
type Request = (path: string, params: Record<string, string>) => Promise<any>;

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

export function extract(person: Row, domain?: string) {
  const emails: Row[] = person?.contact_data?.contact_emails ?? []
  const phones: Row[] = person?.contact_data?.contact_phones ?? []
  const addr = (e: Row) => str(e?.email ?? e?.address ?? e?.value)
  const usable = emails.filter((e) => addr(e) && !['invalid', 'bounced'].includes(String(e?.status ?? '').toLowerCase()))
  const atDomain = domain ? usable.find((e) => addr(e)!.toLowerCase().endsWith(`@${domain.replace(/^www\./, '')}`)) : null
  const work = atDomain ?? usable.find((e) => e?.type === 'work')
  const ownerEmail = addr(work ?? usable[0])
  const num = (p: Row) => str(p?.phone ?? p?.number ?? p?.value)
  const mobile = phones.find((p) => num(p) && String(p?.type).toLowerCase() === 'mobile') ??
    phones.find((p) => num(p) && String(p?.type).toLowerCase() === 'direct') ??
    phones.find((p) => num(p))
  const p = person?.profile_data ?? {}
  const ownerName = str(p.profile_full_name) ??
    str([p.profile_first_name, p.profile_last_name].filter(Boolean).join(' '))
  const job = person?.contact_data?.contact_current_experiences?.[0]
  return {
    found: Boolean(ownerName || ownerEmail || mobile),
    ownerName,
    ownerEmail,
    ownerPhone: mobile ? num(mobile) : null,
    // Only a work address is good enough to stand in as the business email.
    email: work ? addr(work) : null,
    title: str(job?.job_title),
    company: str(job?.company_name),
  }
}


type Contact = ReturnType<typeof extract> & { emailSource?: 'leadocean' | 'website' | 'ai' };
type SiteEmail = { email: string; source: 'website' | 'ai'; ownerMatch: boolean };

const emptyContact = (): Contact => ({ found: false, ownerName: null, ownerEmail: null, ownerPhone: null, email: null, title: null, company: null });

/**
 * Waterfall step after LeadOcean: the website is only read when LeadOcean produced no email at all.
 * `knownOwner` is a name already on the prospect, used to spot the owner's own address.
 */
export async function withWebsiteEmail(
  result: Contact,
  scan: ((ownerName: string | null) => Promise<SiteEmail | null>) | null,
  knownOwner?: string | null,
): Promise<Contact> {
  if (result.email || result.ownerEmail) return { ...result, emailSource: 'leadocean' };
  if (!scan) return result;
  const site = await scan(result.ownerName ?? knownOwner ?? null).catch(() => null);
  if (!site) return result;
  return {
    ...result,
    found: true,
    email: site.email,
    // A shared inbox is not the owner's email; an address carrying their name is.
    ownerEmail: site.ownerMatch ? site.email : result.ownerEmail,
    emailSource: site.source,
  };
}

/** One person reveal, then at most one company lookup for a missing business email. */
export async function enrichSelectedPerson(row: Row | null, domain: string | undefined, request: Request) {
  let person: Row = null;
  if (row) {
    const id = row?.meta?.source_ids?.person_id ?? row?.person_id;
    const response = await request('/v1/people/enrich', {
      person_id: String(id), reveal_email: 'true', reveal_phone: 'true',
    });
    person = response?.data;
  }
  const result: Contact = person ? extract(person, domain) : emptyContact();
  // Name-only people searches can supply the matched employer's domain.
  const employerDomain = str(person?.contact_data?.contact_current_experiences?.[0]?.company_domain) ??
    str(row?.contact_data?.contact_current_experiences?.[0]?.company_domain);
  const companyDomain = (domain ?? employerDomain)?.toLowerCase().replace(/^www\./, '');
  if (!result.email && companyDomain && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(companyDomain)) {
    const company = await request('/v1/companies/enrich', { domain: companyDomain });
    const emails = company?.data?.company_data?.company_emails;
    if (Array.isArray(emails)) {
      const email = emails.map((entry: Row) => {
        if (['invalid', 'bounced'].includes(String(entry?.status ?? '').toLowerCase())) return null;
        return str(typeof entry === 'string' ? entry : entry?.email ?? entry?.address ?? entry?.value);
      }).find((value: string | null) => value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));
      if (email) result.email = email;
    }
    // Company inboxes are not an owner's personal email; main lines are not their cell.
  }
  result.found = Boolean(result.found || result.email);
  return result;
}
