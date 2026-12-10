import { describe, expect, test } from "bun:test";
import { buildContactUpdate, extractDomain, lookupOptions, needsContactLookup } from "./contactEnrichment";

const blank = { email: null, owner_name: null, owner_email: null, owner_phone: null };
const found = { found: true, ownerName: "Pat Lee", ownerEmail: "pat@acme.com", ownerPhone: "+14045550100", email: "pat@acme.com" };

describe("contact enrichment", () => {
  test("fills name, email and cell on an empty prospect", () => {
    expect(buildContactUpdate(blank, found)).toEqual({
      owner_name: "Pat Lee", owner_email: "pat@acme.com", owner_phone: "+14045550100", email: "pat@acme.com",
    });
  });

  test("never overwrites details already entered, and treats N/A as empty", () => {
    const update = buildContactUpdate({ email: "n/a", owner_name: "Sam Roe", owner_email: "N/A", owner_phone: "555-1212" }, found);
    expect(update).toEqual({ owner_email: "pat@acme.com", email: "pat@acme.com" });
  });

  test("N/A website is not a domain", () => {
    expect(extractDomain("N/A")).toBeUndefined();
    expect(extractDomain("https://www.Acme-Roofing.com/contact")).toBe("acme-roofing.com");
  });

  test("saves company inbox separately while preserving the existing owner's name", () => {
    expect(buildContactUpdate({ ...blank, owner_name: "Pat Lee" }, {
      found: true, ownerName: "Other Person", email: "info@acme.com", ownerEmail: null, ownerPhone: null,
    })).toEqual({ email: "info@acme.com" });
  });

  test("a prospect with an email and a named contact is skipped", () => {
    expect(needsContactLookup({ ...blank, email: "a@b.com", owner_name: "Sam", website: "b.com", business_name: "B" })).toBe(false);
    expect(needsContactLookup({ ...blank, email: "a@b.com", website: "N/A", business_name: "B" })).toBe(true);
  });
});

describe("lookup options", () => {
  test("skips the paid person lookup only when the owner and their cell are already on file", () => {
    expect(lookupOptions({ owner_name: "Pat Lee", owner_phone: "555-1212" })).toEqual({ ownerName: "Pat Lee", skipPerson: true });
    expect(lookupOptions({ owner_name: "Pat Lee", owner_phone: "N/A" })).toEqual({ ownerName: "Pat Lee", skipPerson: false });
    expect(lookupOptions({ owner_name: "n/a", owner_phone: "555-1212" })).toEqual({ ownerName: undefined, skipPerson: false });
  });
});
