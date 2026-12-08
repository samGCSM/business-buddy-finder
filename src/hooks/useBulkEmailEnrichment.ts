import { useState, useCallback } from "react";
import { enrichProspectContact, needsContactLookup } from "@/services/contactEnrichment";
import { toast } from "@/hooks/use-toast";
import type { Prospect } from "@/types/prospects";

interface BulkEnrichmentState {
  isEnriching: boolean;
  progress: { current: number; total: number };
  foundCount: number;
}

export const useBulkEmailEnrichment = () => {
  const [state, setState] = useState<BulkEnrichmentState>({
    isEnriching: false,
    progress: { current: 0, total: 0 },
    foundCount: 0,
  });

  const enrichProspects = useCallback(async (prospects: Prospect[], onComplete: () => void) => {
    const enrichable = prospects.filter(needsContactLookup);

    if (enrichable.length === 0) {
      toast({ title: "No prospects to enrich", description: "All selected prospects already have an email and a contact, or lack website/name data." });
      return;
    }

    setState({ isEnriching: true, progress: { current: 0, total: enrichable.length }, foundCount: 0 });
    let found = 0;
    let stoppedBy: string | null = null;

    for (let i = 0; i < enrichable.length; i++) {
      const prospect = enrichable[i];
      setState((prev) => ({ ...prev, progress: { current: i + 1, total: enrichable.length } }));

      try {
        const saved = await enrichProspectContact(prospect);
        if (Object.keys(saved).length > 0) {
          found++;
          setState((prev) => ({ ...prev, foundCount: found }));
        }
      } catch (err) {
        console.error(`Failed to enrich ${prospect.business_name}:`, err);
        // Out of records or a rejected key will fail for every remaining prospect too.
        if (/records are used up|rejected the API key|not set up/i.test(err?.message ?? "")) {
          stoppedBy = err.message;
          break;
        }
      }

      // Rate limit delay (skip after last item)
      if (i < enrichable.length - 1) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    setState({ isEnriching: false, progress: { current: 0, total: 0 }, foundCount: 0 });
    toast(stoppedBy
      ? { title: "Enrichment stopped", description: `${stoppedBy}. Updated ${found} prospect${found !== 1 ? "s" : ""} before stopping.`, variant: "destructive" }
      : { title: "Bulk enrichment complete", description: `Found contact details for ${found} of ${enrichable.length} prospects.` });
    onComplete();
  }, []);

  return { ...state, enrichProspects };
};
