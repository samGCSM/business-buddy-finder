import { describe, expect, test } from 'bun:test'
import { SENT_STATUS, alreadySent, buildLeadPayload, splitName } from './payload'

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
})
