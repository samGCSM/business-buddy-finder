import { describe, expect, test } from 'bun:test';
import {
  acceptAiEmail, createPageFetcher, decodeCloudflareEmail, extractEmails, isPrivateAddress, isPublicHost,
  ownerMatches, pickBestEmail, scanWebsite, type Page,
} from './websiteScanner';
import { withWebsiteEmail } from './enrichment';

const site = (pages: Record<string, string>) => {
  const fetched: string[] = [];
  const fetchPage = async (url: string): Promise<Page | null> => {
    fetched.push(url);
    return url in pages ? { url, html: pages[url] } : null;
  };
  return { fetched, fetchPage };
};
const cf = (email: string, key = 0x5a) =>
  key.toString(16).padStart(2, '0') + [...email].map((c) => (c.charCodeAt(0) ^ key).toString(16).padStart(2, '0')).join('');

describe('free website email scan', () => {
  test('reads a mailto link on the homepage and stops there', async () => {
    const { fetched, fetchPage } = site({ 'https://acme.com/': '<a href="mailto:Info@Acme.com?subject=Hi">Email us</a>' });
    expect(await scanWebsite('acme.com', { fetchPage })).toEqual({ email: 'info@acme.com', source: 'website', ownerMatch: false });
    expect(fetched).toEqual(['https://acme.com/']);
  });

  test('follows the contact page linked from the homepage', async () => {
    const { fetched, fetchPage } = site({
      'https://acme.com/': '<a href="/about">About</a><a href="/contact-acme/">Contact</a>',
      'https://acme.com/contact-acme/': '<p>Write to office@acme.com today.</p>',
    });
    expect((await scanWebsite('acme.com', { fetchPage }))?.email).toBe('office@acme.com');
    expect(fetched).toEqual(['https://acme.com/', 'https://acme.com/contact-acme/']);
  });

  test('tries the www address when the bare one does not answer', async () => {
    const { fetchPage } = site({ 'https://www.acme.com/': 'sales@acme.com' });
    expect((await scanWebsite('acme.com', { fetchPage }))?.email).toBe('sales@acme.com');
  });

  test('decodes hidden addresses: Cloudflare, HTML entities, [at]/[dot] and structured data', () => {
    expect(decodeCloudflareEmail(cf('pat@acme.com'))).toBe('pat@acme.com');
    const emails = (html: string) => extractEmails(html).map((c) => c.email);
    expect(emails(`<a class="__cf_email__" data-cfemail="${cf('pat@acme.com')}">[email&#160;protected]</a>`)).toEqual(['pat@acme.com']);
    expect(emails('<p>info&#64;acme&#46;com</p>')).toEqual(['info@acme.com']);
    expect(emails('<p>office [at] acme [dot] com</p>')).toEqual(['office@acme.com']);
    expect(emails('<p>jobs at acme dot com</p>')).toEqual(['jobs@acme.com']);
    expect(emails('<script type="application/ld+json">{"email":"mailto:hello@acme.com"}</script>')).toEqual(['hello@acme.com']);
  });

  test('ordinary sentences and file names are not addresses', () => {
    expect(extractEmails('<p>Look at acme.com or call us at 555.123.4567</p><img src="logo@2x.png">')).toEqual([]);
  });

  test('ignores placeholders, site builders, trackers and the web designer', () => {
    const html = `user@example.com noreply@acme.com abc@sentry.io 0123456789abcdef0123456789abcdef@sentry-next.wixpress.com
      <a href="mailto:hi@pixelagency.io">Site by Pixel</a>`;
    expect(pickBestEmail(extractEmails(html), 'acme.com')).toBeNull();
  });

  test('prefers the owner, then the site inbox, over a free mailbox or the wrong desk', () => {
    const list = extractEmails('careers@acme.com acmeroofing@gmail.com info@acme.com pat.lee@acme.com');
    expect(pickBestEmail(list, 'acme.com', 'Pat Lee')).toMatchObject({ email: 'pat.lee@acme.com', ownerMatch: true });
    expect(pickBestEmail(list, 'acme.com', 'Sam Roe')).toMatchObject({ email: 'info@acme.com', ownerMatch: false });
    expect(pickBestEmail(extractEmails('acmeroofing@gmail.com'), 'acme.com')?.email).toBe('acmeroofing@gmail.com');
    expect(pickBestEmail(extractEmails('info@smithroofingllc.com'), 'smithroofing.com')?.email).toBe('info@smithroofingllc.com');
  });

  test('falls back to plain http and gives up once the time budget is spent', async () => {
    const { fetchPage } = site({ 'http://www.acme.com/': 'info@acme.com' });
    expect((await scanWebsite('acme.com', { fetchPage }))?.email).toBe('info@acme.com');
    const slow = site({ 'http://www.acme.com/': 'info@acme.com' });
    expect(await scanWebsite('acme.com', { fetchPage: slow.fetchPage, budgetMs: -1 })).toBeNull();
    expect(slow.fetched).toEqual([]);
  });

  test("a shared inbox is never mistaken for the owner's address", () => {
    expect(ownerMatches('estimates', 'Tim Reed')).toBe(false);
    expect(ownerMatches('artisan', 'Art Jones')).toBe(false);
    expect(ownerMatches('info', 'Info Smith')).toBe(false);
    for (const local of ['tim', 'reed', 'tim.reed', 'timreed', 'treed', 'timr', 'tim_reed22']) expect(ownerMatches(local, 'Tim Reed')).toBe(true);
    expect(pickBestEmail(extractEmails('estimates@acme.com'), 'acme.com', 'Tim Reed')).toMatchObject({ email: 'estimates@acme.com', ownerMatch: false });
  });

  test('never scans social profiles or directories', async () => {
    const { fetched, fetchPage } = site({});
    expect(await scanWebsite('facebook.com', { fetchPage })).toBeNull();
    expect(await scanWebsite('m.yelp.com', { fetchPage })).toBeNull();
    expect(fetched).toEqual([]);
  });
});

describe('AI last resort', () => {
  const pages = { 'https://acme.com/': '<p>Email: pat (remove this) @ acme . com</p>' };

  test('is not called when the free scan finds an address', async () => {
    let asked = 0;
    const { fetchPage } = site({ 'https://acme.com/': 'info@acme.com' });
    await scanWebsite('acme.com', { fetchPage, askAi: async () => { asked++; return null; } });
    expect(asked).toBe(0);
  });

  test('is not called when the site cannot be loaded or shows no contact wording', async () => {
    let asked = 0;
    const askAi = async () => { asked++; return 'pat@acme.com'; };
    expect(await scanWebsite('acme.com', { ...site({}), askAi })).toBeNull();
    expect(await scanWebsite('acme.com', { ...site({ 'https://acme.com/': '<h1>Roofing done right</h1>' }), askAi })).toBeNull();
    expect(asked).toBe(0);
  });

  test('is asked once with a short snippet and its answer is used when written on the page', async () => {
    const snippets: string[] = [];
    const result = await scanWebsite('acme.com', { ...site(pages), askAi: async (s) => { snippets.push(s); return 'pat@acme.com'; } });
    expect(result).toEqual({ email: 'pat@acme.com', source: 'ai', ownerMatch: false });
    expect(snippets).toHaveLength(1);
    expect(snippets[0].length).toBeLessThanOrEqual(3000);
  });

  test('rejects made-up, off-site or non-address answers, and survives an AI failure', async () => {
    const text = 'Email: pat (remove this) @ acme . com';
    expect(acceptAiEmail('NONE', text, 'acme.com')).toBeNull();
    expect(acceptAiEmail('owner@acme.com', text, 'acme.com')).toBeNull();
    expect(acceptAiEmail('pat@evil.io', text, 'acme.com')).toBeNull();
    expect(acceptAiEmail('pat@acme.net', text, 'acme.com')).toBeNull();
    expect(acceptAiEmail('pat@acme.com', 'pat [at] acme [dot] com', 'acme.com')).toBe('pat@acme.com');
    expect(acceptAiEmail('The address is Pat@Acme.com.', text, 'acme.com')).toBe('pat@acme.com');
    expect(await scanWebsite('acme.com', { ...site(pages), askAi: async () => { throw new Error('down'); } })).toBeNull();
  });
});

describe('waterfall order', () => {
  const leadOcean = { found: true, ownerName: 'Pat Lee', ownerEmail: null, ownerPhone: '+14045550100', email: null, title: null, company: null };

  test('an email from LeadOcean stops the waterfall', async () => {
    let scans = 0;
    const scan = async () => { scans++; return null; };
    expect((await withWebsiteEmail({ ...leadOcean, email: 'info@acme.com' }, scan)).emailSource).toBe('leadocean');
    expect((await withWebsiteEmail({ ...leadOcean, ownerEmail: 'pat@acme.com' }, scan)).emailSource).toBe('leadocean');
    expect(scans).toBe(0);
  });

  test('a website inbox becomes the business email only, keeping the owner name and cell', async () => {
    const result = await withWebsiteEmail(leadOcean, async (owner) => {
      expect(owner).toBe('Pat Lee');
      return { email: 'info@acme.com', source: 'website', ownerMatch: false };
    });
    expect(result).toMatchObject({ ownerName: 'Pat Lee', ownerPhone: '+14045550100', email: 'info@acme.com', ownerEmail: null, emailSource: 'website' });
  });

  test("an address carrying the owner's name also fills the owner email", async () => {
    const empty = { ...leadOcean, found: false, ownerName: null, ownerPhone: null };
    const result = await withWebsiteEmail(empty, async (owner) => {
      expect(owner).toBe('Pat Lee');
      return { email: 'pat@acme.com', source: 'ai', ownerMatch: true };
    }, 'Pat Lee');
    expect(result).toMatchObject({ found: true, email: 'pat@acme.com', ownerEmail: 'pat@acme.com', emailSource: 'ai' });
  });

  test('a failed or empty scan leaves the LeadOcean result untouched', async () => {
    expect(await withWebsiteEmail(leadOcean, async () => { throw new Error('boom'); })).toEqual(leadOcean);
    expect(await withWebsiteEmail(leadOcean, null)).toEqual(leadOcean);
  });
});

describe('safe page fetching', () => {
  const html = (body: string, init: ResponseInit = {}) =>
    new Response(body, { headers: { 'content-type': 'text/html' }, ...init });

  test('refuses internal hosts and addresses', () => {
    for (const host of ['localhost', 'intranet', 'db.internal', 'printer.local', '10.0.0.5', '[::1]', '0x7f.1']) expect(isPublicHost(host)).toBe(false);
    expect(isPublicHost('acme-roofing.com')).toBe(true);
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) expect(isPrivateAddress(ip)).toBe(true);
    expect(isPrivateAddress('93.184.216.34')).toBe(false);
  });

  test('does not request a host that points at a private address', async () => {
    let requests = 0;
    const fetchPage = createPageFetcher({ fetch: async () => { requests++; return html('x'); }, resolve: async () => ['169.254.169.254'] });
    expect(await fetchPage('https://acme.com/')).toBeNull();
    expect(requests).toBe(0);
  });

  test('does not request a host whose address cannot be checked', async () => {
    let requests = 0;
    const fetch = async () => { requests++; return html('x'); };
    expect(await createPageFetcher({ fetch, resolve: async () => [] })('https://acme.com/')).toBeNull();
    expect(await createPageFetcher({ fetch, resolve: async () => { throw new Error('dns down'); } })('https://acme.com/')).toBeNull();
    expect(await createPageFetcher({ fetch, resolve: async () => ['93.184.216.34'] })('https://acme.com/')).not.toBeNull();
    expect(requests).toBe(1);
  });

  test('checks every redirect hop and stops at an internal one', async () => {
    const seen: string[] = [];
    const fetchPage = createPageFetcher({
      fetch: async (url) => {
        seen.push(url);
        return url === 'https://acme.com/'
          ? new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data' } })
          : html('secret@acme.com');
      },
    });
    expect(await fetchPage('https://acme.com/')).toBeNull();
    expect(seen).toEqual(['https://acme.com/']);
  });

  test('follows a public redirect, and rejects other ports, non-pages and oversized bodies', async () => {
    const fetchPage = createPageFetcher({
      maxBytes: 10,
      fetch: async (url) => {
        if (url === 'https://acme.com/') return new Response(null, { status: 301, headers: { location: 'https://www.acme.com/home' } });
        if (url.endsWith('.pdf')) return new Response('%PDF', { headers: { 'content-type': 'application/pdf' } });
        if (url.endsWith('/missing')) return html('nope', { status: 404 });
        return html('0123456789abcdefghij');
      },
    });
    expect(await fetchPage('https://acme.com/')).toEqual({ url: 'https://www.acme.com/home', html: '0123456789abcdefghij'.slice(0, 20) });
    expect(await fetchPage('https://acme.com:8443/')).toBeNull();
    expect(await fetchPage('ftp://acme.com/')).toBeNull();
    expect(await fetchPage('https://acme.com/a.pdf')).toBeNull();
    expect(await fetchPage('https://acme.com/missing')).toBeNull();
  });
});
