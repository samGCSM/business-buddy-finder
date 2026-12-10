import { describe, expect, it } from "bun:test";
import { callPhone, matchesCallSearch, telHref } from "./callContact";

describe("Calls Report phone", () => {
  it("shows the business phone when there is one", () => {
    expect(callPhone({ phone_number: "(904) 555-0100", owner_phone: "904-555-0199" })).toBe("(904) 555-0100");
  });

  it("falls back to the owner's phone when the business phone is blank or N/A", () => {
    expect(callPhone({ phone_number: "", owner_phone: "904-555-0199" })).toBe("904-555-0199");
    expect(callPhone({ phone_number: " n/a ", owner_phone: "904-555-0199" })).toBe("904-555-0199");
    expect(callPhone({ phone_number: null, owner_phone: "904-555-0199" })).toBe("904-555-0199");
  });

  it("shows nothing when neither number exists or there is no linked prospect", () => {
    expect(callPhone({ phone_number: "N/A", owner_phone: null })).toBe("");
    expect(callPhone(null)).toBe("");
    expect(callPhone(undefined)).toBe("");
  });

  it("builds a dialable link", () => {
    expect(telHref("+1 (904) 555-0100")).toBe("tel:+19045550100");
  });
});

describe("Calls Report search", () => {
  const account = {
    account_name: "Apex Roofing",
    customer_number: "PR-1a2b3c4d",
    prospect: { phone_number: "(904) 555-0100", owner_phone: null },
  };

  it("finds accounts by name, customer number or phone", () => {
    expect(matchesCallSearch("apex", account)).toBe(true);
    expect(matchesCallSearch("pr-1a2b", account)).toBe(true);
    expect(matchesCallSearch("904-555", account)).toBe(true);
    expect(matchesCallSearch("5550100", account)).toBe(true);
  });

  it("does not match unrelated text or accounts without a phone", () => {
    expect(matchesCallSearch("gold standard", account)).toBe(false);
    expect(matchesCallSearch("813555", account)).toBe(false);
    expect(matchesCallSearch("904555", { ...account, prospect: null })).toBe(false);
    expect(matchesCallSearch("", account)).toBe(true);
  });
});
