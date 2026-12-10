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

const US_STATE_CODES = new Set(
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR GU VI AS MP'.split(' '),
)

/** Parse comma-separated US addresses without guessing missing locality details. */
export function splitAddress(address?: string | null) {
  const full = clean(address)
  const fallback = { street: full, city: '', state: '', zip: '' }
  if (!full) return fallback
  const parts = full.split(',').map((part) => part.trim())
  if (/^(USA|US|U\.S\.A\.?|United States(?: of America)?)$/i.test(parts[parts.length - 1])) parts.pop()
  if (parts.length < 2 || parts.some((part) => !part)) return fallback
  const region = parts[parts.length - 1].match(/^([A-Za-z]{2})(?:\s+(\d{5}(?:-\d{4})?))?$/)
  if (!region || !US_STATE_CODES.has(region[1].toUpperCase())) return fallback
  const city = parts[parts.length - 2]
  // A missing city may leave a street or suite here; do not turn it into locality data.
  if (/^\d|^(?:suite|ste|unit|apt|apartment|building|bldg|floor|fl|#|p\.?\s*o\.?\s+box)\b|\b(?:street|st|road|rd|avenue|ave|boulevard|blvd|lane|ln|drive|dr|court|ct|highway|hwy|parkway|pkwy|place|pl|way)\.?$/i.test(city)) return fallback
  return {
    street: parts.slice(0, -2).join(', '),
    city,
    state: region[1].toUpperCase(),
    zip: region[2] ?? '',
  }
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
  /** The person's Salesforce User ID, when one is saved on their team member record. */
  salesforceId?: string | null
}

/** Salesforce User IDs start with 005 and are 15 or 18 letters and digits. */
export const SALESFORCE_USER_ID = /^005[A-Za-z0-9]{12}(?:[A-Za-z0-9]{3})?$/

/** Only a well-formed ID is handed on: a malformed owner makes Salesforce reject the whole Lead. */
const salesforceId = (value?: string | null): string => {
  const v = clean(value)
  return SALESFORCE_USER_ID.test(v) ? v : ''
}

export function buildLeadPayload(p: ProspectRow, sentBy: Person, salesperson: Person, sentAt: string) {
  const { first, last } = splitName(p.owner_name)
  const addressParts = splitAddress(p.business_address)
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
    ...addressParts,
    area: clean(p.territory),
    priority: clean(p.priority),
    previous_status: clean(p.status),
    rating: p.rating ?? null,
    review_count: p.review_count ?? null,
    notes: clean(p.notes),
    lead_source: 'Business Buddy',
    salesperson_name: clean(salesperson.name),
    salesperson_email: clean(salesperson.email),
    // Maps to Lead Owner in Salesforce; blank when the salesperson has no ID saved.
    salesperson_salesforce_id: salesforceId(salesperson.salesforceId),
    sent_by_name: clean(sentBy.name),
    sent_by_email: clean(sentBy.email),
    sent_by_salesforce_id: salesforceId(sentBy.salesforceId),
    sent_at: sentAt,
  }
}
