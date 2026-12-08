import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: vi.fn() } } }));

import { isSessionExpired } from "./session";

const DAY = 24 * 60 * 60 * 1000;

describe("sign-in expiry", () => {
  const now = Date.UTC(2026, 11, 8);

  it("keeps a sign-in that is 13 days old", () => {
    expect(isSessionExpired(now - 13 * DAY, now)).toBe(false);
  });

  it("ends a sign-in that is older than 14 days", () => {
    expect(isSessionExpired(now - 15 * DAY, now)).toBe(true);
  });

  it("treats a sign-in with no start time as expired", () => {
    expect(isSessionExpired(null, now)).toBe(true);
  });
});
