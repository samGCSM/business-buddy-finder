// What a prospect looks like when it is handed to Zapier as a Salesforce Lead.
export const SENT_STATUS = 'Sent to SF'

export const alreadySent = (status?: string | null) => (status ?? '').trim().toLowerCase() === SENT_STATUS.toLowerCase()

/** Empty or "N/A" (any case) counts as missing, as everywhere else in the app. */
const clean = (value?: string | null): string => {
  const v = (value ?? '').trim()
  return v.toLowerCase() === 'n/a' ? '' : v
}

export function splitName(name?: string | null): { first: string; last: string } {
  const parts = clean(name).split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { first: '', last: '' }
  if (parts.length === 1) return { first: '', last: parts[0] }
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] }
}

export interface ProspectRow {
  id: string
  business_name: string
  notes?: string | null
  website?: string | null
  email?: string | null
  business_address?: string | null
  phone_number?: string | null
  owner_name?: string | null
  owner_phone?: string | null
  owner_email?: string | null
  status?: string | null
  priority?: string | null
  rating?: number | null
  review_count?: number | null
  territory?: string | null
}

export interface Person {
  name?: string | null
  email?: string | null
}

export function buildLeadPayload(p: ProspectRow, sentBy: Person, salesperson: Person, sentAt: string) {
  const { first, last } = splitName(p.owner_name)
  return {
    prospect_id: p.id,
    company: clean(p.business_name),
    contact_name: clean(p.owner_name),
    first_name: first,
    // Salesforce refuses a Lead without a last name.
    last_name: last || 'Unknown',
    // The direct contact's details win over the general business ones.
    email: clean(p.owner_email) || clean(p.email),
    business_email: clean(p.email),
    phone: clean(p.phone_number),
    mobile_phone: clean(p.owner_phone),
    website: clean(p.website),
    address: clean(p.business_address),
    area: clean(p.territory),
    priority: clean(p.priority),
    previous_status: clean(p.status),
    rating: p.rating ?? null,
    review_count: p.review_count ?? null,
    notes: clean(p.notes),
    lead_source: 'Business Buddy',
    salesperson_name: clean(salesperson.name),
    salesperson_email: clean(salesperson.email),
    sent_by_name: clean(sentBy.name),
    sent_by_email: clean(sentBy.email),
    sent_at: sentAt,
  }
}
