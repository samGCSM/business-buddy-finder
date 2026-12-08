import { describe, expect, test } from 'bun:test';
import { enrichSelectedPerson } from './enrichment';

const row = { meta: { source_ids: { person_id: '123' } } };
const owner = {
  profile_data: { profile_full_name: 'Pat Lee' },
  contact_data: { contact_emails: [], contact_phones: [] },
};

describe('LeadOcean phone reveal and company fallback', () => {
  test('requests email AND phone details for the chosen person', async () => {
    const calls: unknown[] = [];
    const result = await enrichSelectedPerson(row, 'acme.com', async (path, params) => {
      calls.push([path, params]);
      return { data: { ...owner, contact_data: {
        contact_emails: [{ email: 'pat@acme.com', type: 'work' }],
        contact_phones: [{ phone: '+14045550100', type: 'mobile' }],
      } } };
    });
    expect(calls).toEqual([['/v1/people/enrich', {
      person_id: '123', reveal_email: 'true', reveal_phone: 'true',
    }]]);
    expect(result.ownerPhone).toBe('+14045550100');
  });

  test('fills business email from company without putting it in owner email or cell', async () => {
    const calls: string[] = [];
    const result = await enrichSelectedPerson(row, 'acme.com', async (path) => {
      calls.push(path);
      return { data: path.includes('/people/') ? owner : { company_data: {
        company_emails: ['info@acme.com'], company_phones: ['+14045550200'],
      } } };
    });
    expect(calls).toEqual(['/v1/people/enrich', '/v1/companies/enrich']);
    expect(result).toMatchObject({ ownerName: 'Pat Lee', email: 'info@acme.com', ownerEmail: null, ownerPhone: null });
  });

  test('still looks up company email when no person is found', async () => {
    const result = await enrichSelectedPerson(null, 'acme.com', async (path, params) => {
      expect(path).toBe('/v1/companies/enrich');
      expect(params).toEqual({ domain: 'acme.com' });
      return { data: { company_data: { company_emails: [{ email: 'office@acme.com' }] } } };
    });
    expect(result).toMatchObject({ found: true, email: 'office@acme.com', ownerName: null });
  });

  test('retains person details when company has no match', async () => {
    const result = await enrichSelectedPerson(row, 'acme.com', async (path) =>
      path.includes('/people/') ? { data: owner } : null);
    expect(result).toMatchObject({ found: true, ownerName: 'Pat Lee', email: null, ownerPhone: null });
  });

  test('uses a matched employer domain for a name-only lookup and ignores invalid inboxes', async () => {
    const result = await enrichSelectedPerson(row, undefined, async (path, params) => {
      if (path.includes('/people/')) return { data: { ...owner, contact_data: {
        ...owner.contact_data, contact_current_experiences: [{ company_domain: 'acme.com' }],
      } } };
      expect(params).toEqual({ domain: 'acme.com' });
      return { data: { company_data: { company_emails: [
        { email: 'bad@acme.com', status: 'bounced' }, 'N/A', { address: 'info@acme.com' },
      ] } } };
    });
    expect(result.email).toBe('info@acme.com');
  });

  test('does not invent a company match without a domain', async () => {
    let calls = 0;
    const result = await enrichSelectedPerson(null, undefined, async () => { calls++; return null; });
    expect(calls).toBe(0);
    expect(result.found).toBe(false);
  });
});