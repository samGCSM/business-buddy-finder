import { supabase } from "@/integrations/supabase/client";
import type { Prospect } from "@/types/prospects";

export interface ContactLookupResult {
  found: boolean;
  ownerName?: string | null;
  ownerEmail?: string | null;
  ownerPhone?: string | null;
  email?: string | null;
  title?: string | null;
  /** Where the email came from: LeadOcean, the business's website, or the AI read of that website. */
  emailSource?: "leadocean" | "website" | "ai";
}

type ContactFields = Pick<Prospect, "email" | "owner_name" | "owner_email" | "owner_phone">;
type LookupSource = Pick<Prospect, "website" | "business_name">;

/** Empty or "N/A" (any case) counts as missing. */
export const isMissing = (value?: string | null) => {
  const v = (value ?? "").trim().toLowerCase();
  return v === "" || v === "n/a";
};

export const extractDomain = (website?: string | null): string | undefined => {
  if (isMissing(website)) return undefined;
  try {
    const url = website!.trim().startsWith("http") ? website!.trim() : `https://${website!.trim()}`;
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return host.includes(".") ? host : undefined;
  } catch {
    return undefined;
  }
};

/** A prospect is worth looking up while it has no business email or no named contact. */
export const needsContactLookup = (p: ContactFields & LookupSource) =>
  (isMissing(p.email) || isMissing(p.owner_name)) && (!!extractDomain(p.website) || !isMissing(p.business_name));

/** Only fills blanks: details someone already typed in are never overwritten. */
export const buildContactUpdate = (prospect: ContactFields, result: ContactLookupResult): Partial<ContactFields> => {
  const update: Partial<ContactFields> = {};
  if (isMissing(prospect.owner_name) && result.ownerName) update.owner_name = result.ownerName;
  if (isMissing(prospect.owner_email) && result.ownerEmail) update.owner_email = result.ownerEmail;
  if (isMissing(prospect.owner_phone) && result.ownerPhone) update.owner_phone = result.ownerPhone;
  const businessEmail = result.email ?? result.ownerEmail;
  if (isMissing(prospect.email) && businessEmail) update.email = businessEmail;
  return update;
};

/** With the owner and their cell already on file only an email is missing, so no paid person lookup is needed. */
export const lookupOptions = (p: Pick<Prospect, "owner_name" | "owner_phone">) => ({
  ownerName: isMissing(p.owner_name) ? undefined : p.owner_name!.trim(),
  skipPerson: !isMissing(p.owner_name) && !isMissing(p.owner_phone),
});

export const lookupContact = async (
  website?: string | null,
  companyName?: string | null,
  options: { ownerName?: string; skipPerson?: boolean } = {},
): Promise<ContactLookupResult> => {
  const domain = extractDomain(website);
  const name = isMissing(companyName) ? undefined : companyName!.trim();
  const { data, error } = await supabase.functions.invoke("enrich-prospect-contact", {
    body: { domain, companyName: name, ...options },
  });
  if (error) {
    let message = error.message;
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.error) message = body.error;
    } catch { /* keep the generic message */ }
    throw new Error(message);
  }
  return data as ContactLookupResult;
};

/** Looks a prospect up and saves whatever blanks it can fill. Returns the saved fields. */
export const enrichProspectContact = async (prospect: ContactFields & LookupSource & { id: string }) => {
  const result = await lookupContact(prospect.website, prospect.business_name, lookupOptions(prospect));
  if (!result?.found) return {};
  const update = buildContactUpdate(prospect, result);
  if (Object.keys(update).length === 0) return {};
  const { error } = await supabase.from("prospects").update(update).eq("id", prospect.id);
  if (error) throw error;
  return update;
};
