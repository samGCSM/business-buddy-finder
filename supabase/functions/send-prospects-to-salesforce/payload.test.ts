import { describe, expect, test } from 'bun:test'
import { SENT_STATUS, alreadySent, buildLeadPayload, splitName, splitAddress } from './payload'

const prospect = {
  id: 'p1', business_name: 'Apex Roofing Group', owner_name: 'John Paul Gurtler',
  owner_email: 'john@apex.com', email: 'info@apex.com', owner_phone: '555-1111', phone_number: '555-2222',
  website: 'N/A', territory: 'Atlanta', status: 'Warm Lead',
}
const build = (p = prospect) =>
  buildLeadPayload(p, { name: 'Sam Sup', email: 's@x.com' }, { name: 'Rita Rep', email: 'r@x.com' }, '2026-12-09T00:00:00Z')

describe('Salesforce lead hand-off', () => {
  test('a sent prospect is marked "Sent to SF" and is not sent twice', () => {
    expect(SENT_STATUS).toBe('Sent to SF')
    expect(alreadySent('Sent to SF')).toBe(true)
    expect(alreadySent(' sent to sf ')).toBe(true)
    expect(alreadySent('Warm Lead')).toBe(false)
    expect(alreadySent(null)).toBe(false)
  })

  test('contact name is split and the direct contact details come first', () => {
    const lead = build()
    expect(lead.company).toBe('Apex Roofing Group')
    expect(lead.first_name).toBe('John Paul')
    expect(lead.last_name).toBe('Gurtler')
    expect(lead.email).toBe('john@apex.com')
    expect(lead.mobile_phone).toBe('555-1111')
    expect(lead.phone).toBe('555-2222')
    expect(lead.website).toBe('')
    expect(lead.salesperson_name).toBe('Rita Rep')
    expect(lead.sent_by_name).toBe('Sam Sup')
  })

  test('a prospect with no contact still makes a valid lead', () => {
    const lead = build({ ...prospect, owner_name: null, owner_email: 'n/a' })
    expect(lead.last_name).toBe('Unknown')
    expect(lead.first_name).toBe('')
    expect(lead.email).toBe('info@apex.com')
    expect(splitName('Cher')).toEqual({ first: '', last: 'Cher' })
  })

  test('sends separate Salesforce address fields and keeps the full address', () => {
    const business_address = '33 Panther Lane STE 4, Ponte Vedra Beach, FL 32081, USA'
    const lead = buildLeadPayload({ ...prospect, business_address }, {}, {}, '2026-12-10T00:00:00Z')
    expect(lead.address).toBe(business_address)
    expect(lead.street).toBe('33 Panther Lane STE 4')
    expect(lead.city).toBe('Ponte Vedra Beach')
    expect(lead.state).toBe('FL')
    expect(lead.zip).toBe('32081')
  })

  test('keeps suite commas in the street and preserves leading zeros and ZIP+4', () => {
    expect(splitAddress('123 Main St, Suite 4, Boston, ma 02108-1234, United States')).toEqual({
      street: '123 Main St, Suite 4', city: 'Boston', state: 'MA', zip: '02108-1234',
    })
  })

  test('handles addresses without a country or ZIP without inventing values', () => {
    expect(splitAddress('300 W Adams St, Jacksonville, FL 32202')).toEqual({
      street: '300 W Adams St', city: 'Jacksonville', state: 'FL', zip: '32202',
    })
    expect(splitAddress('300 W Adams St, Jacksonville, FL')).toEqual({
      street: '300 W Adams St', city: 'Jacksonville', state: 'FL', zip: '',
    })
    expect(splitAddress('Jacksonville, FL 32202, US')).toEqual({
      street: '', city: 'Jacksonville', state: 'FL', zip: '32202',
    })
  })

  test('keeps incomplete or unrecognised addresses intact rather than guessing', () => {
    for (const street of ['14429 SW 2nd Pl', '123 Main St Boston MA 02108', '123 Main St, , FL 32202', '123 Main St, Toronto, ON M5V 2T6, Canada']) {
      expect(splitAddress(street)).toEqual({ street, city: '', state: '', zip: '' })
    }
    for (const address of [null, undefined, '', 'N/A', ' n/a ']) {
      expect(splitAddress(address)).toEqual({ street: '', city: '', state: '', zip: '' })
    }
  })

  test('does not mistake a street or suite for a missing city', () => {
    for (const street of ['123 Main St, FL 32202', '123 Main St, Suite 4, FL 32202', 'Main Street, FL 32202']) {
      expect(splitAddress(street)).toEqual({ street, city: '', state: '', zip: '' })
    }
    expect(splitAddress('Jacksonville, FL 32202')).toEqual({ street: '', city: 'Jacksonville', state: 'FL', zip: '32202' })
  })

  test("the salesperson's Salesforce ID is sent for Lead Owner", () => {
    const pratt = { name: 'Pratt Stubbs', email: 'pratt@x.com', salesforceId: '005PH000005No9JYAS' }
    const lead = buildLeadPayload(prospect, { name: 'Sam Sup' }, pratt, '2026-12-10T00:00:00Z')
    expect(lead.salesperson_salesforce_id).toBe('005PH000005No9JYAS')
    expect(lead.salesperson_name).toBe('Pratt Stubbs')
    expect(lead.sent_by_salesforce_id).toBe('')
  })

  test('a missing or malformed Salesforce ID is sent blank, never a name or a guess', () => {
    const owner = (salesforceId?: string | null) =>
      buildLeadPayload(prospect, {}, { name: 'Pratt Stubbs', salesforceId }, '2026-12-10T00:00:00Z').salesperson_salesforce_id
    expect(owner(undefined)).toBe('')
    expect(owner('N/A')).toBe('')
    expect(owner('Pratt Stubbs')).toBe('')
    expect(owner('003PH000005No9JYAS')).toBe('') // a Contact ID, not a User
    expect(owner('005PH000005No9J')).toBe('005PH000005No9J') // 15-character form
    expect(owner(' 005PH000005No9JYAS ')).toBe('005PH000005No9JYAS')
  })
})
