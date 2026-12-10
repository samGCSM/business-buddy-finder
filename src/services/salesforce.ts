import { supabase } from "@/integrations/supabase/client";

export const SENT_TO_SF_STATUS = "Sent to SF";
const BATCH = 50;

export const isSentToSalesforce = (status?: string | null) =>
  (status ?? "").trim().toLowerCase() === SENT_TO_SF_STATUS.toLowerCase();

export interface SalesforceSendResult {
  sent: number;
  skipped: number;
  failed: number;
  error: string | null;
}

/** Sends prospects to Salesforce (through Zapier); the server marks each sent one "Sent to SF". */
export const sendProspectsToSalesforce = async (prospectIds: string[]): Promise<SalesforceSendResult> => {
  const total: SalesforceSendResult = { sent: 0, skipped: 0, failed: 0, error: null };
  for (let i = 0; i < prospectIds.length; i += BATCH) {
    const batch = prospectIds.slice(i, i + BATCH);
    if (total.error) {
      total.failed += batch.length;
      continue;
    }
    const { data, error } = await supabase.functions.invoke("send-prospects-to-salesforce", {
      body: { prospectIds: batch },
    });
    if (error) {
      let message = "Could not send to Salesforce";
      try {
        const body = await (error as { context?: Response }).context?.json();
        if (body?.error) message = body.error;
      } catch { /* keep the generic message */ }
      total.failed += batch.length;
      total.error = message;
      continue;
    }
    total.sent += data?.sent ?? 0;
    total.skipped += data?.skipped ?? 0;
    total.failed += data?.failed ?? 0;
    total.error = data?.error ?? null;
  }
  return total;
};

export const describeSalesforceSend = (r: SalesforceSendResult) => {
  const parts: string[] = [];
  if (r.sent) parts.push(`${r.sent} sent`);
  if (r.skipped) parts.push(`${r.skipped} already sent`);
  if (r.failed) parts.push(`${r.failed} failed`);
  const summary = parts.join(", ") || "Nothing to send";
  return r.error ? `${summary}. ${r.error}.` : summary;
};

/** Salesforce User IDs start with 005 and are 15 or 18 letters and digits. */
export const isSalesforceUserId = (value: string) => /^005[A-Za-z0-9]{12}(?:[A-Za-z0-9]{3})?$/.test(value.trim());
