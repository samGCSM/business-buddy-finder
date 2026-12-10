export interface CallProspect {
  id: string;
  business_name: string | null;
  phone_number: string | null;
  owner_name: string | null;
  owner_phone: string | null;
  email: string | null;
  owner_email: string | null;
  business_address: string | null;
  website: string | null;
  status: string | null;
  priority: string | null;
  rating: number | null;
  review_count: number | null;
  territory: string | null;
  notes: string | null;
}

/** Blank and "N/A" (any case) count as missing. */
export const present = (value?: string | null): string => {
  const text = (value ?? "").trim();
  return !text || text.toLowerCase() === "n/a" ? "" : text;
};

/** Number shown on the Calls Report: business phone first, then the owner's. */
export const callPhone = (
  prospect?: Pick<CallProspect, "phone_number" | "owner_phone"> | null
): string => present(prospect?.phone_number) || present(prospect?.owner_phone);

export const telHref = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, "")}`;

export const websiteHref = (website: string): string =>
  /^https?:\/\//i.test(website) ? website : `https://${website}`;

export const mapsHref = (address: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

const digits = (value: string) => value.replace(/\D/g, "");

/** Search match on account name, customer number or phone (digits only for phones). */
export const matchesCallSearch = (
  query: string,
  account?: { account_name?: string | null; customer_number?: string | null; prospect?: Pick<CallProspect, "phone_number" | "owner_phone"> | null } | null
): boolean => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if ((account?.account_name || "").toLowerCase().includes(q)) return true;
  if ((account?.customer_number || "").toLowerCase().includes(q)) return true;
  const qDigits = digits(q);
  if (qDigits.length < 3) return false;
  return [account?.prospect?.phone_number, account?.prospect?.owner_phone].some((p) =>
    digits(present(p)).includes(qDigits)
  );
};
