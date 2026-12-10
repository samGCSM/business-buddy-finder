import { useState } from 'react';
import { toast } from "@/hooks/use-toast";
import { enrichProspectContact, needsContactLookup } from "@/services/contactEnrichment";
import type { Prospect } from "@/types/prospects";

const LABELS: Record<string, string> = {
  email: "email",
  owner_name: "contact name",
  owner_email: "contact email",
  owner_phone: "contact cell",
};

export const useEmailEnrichment = () => {
  const [enrichingProspectId, setEnrichingProspectId] = useState<string | null>(null);

  const enrichProspect = async (prospect: Prospect) => {
    if (!needsContactLookup({ ...prospect, email: null })) {
      toast({
        title: "Error",
        description: "Website or company name is required to look up contact details",
        variant: "destructive",
      });
      return false;
    }

    setEnrichingProspectId(prospect.id);
    try {
      const saved = await enrichProspectContact(prospect);
      const fields = Object.keys(saved);
      if (fields.length > 0) {
        toast({ title: "Contact details found", description: `Saved ${fields.map((f) => LABELS[f] ?? f).join(", ")}` });
        return true;
      }
      toast({ title: "Nothing found", description: "No new contact details were found from LeadOcean or the business's website" });
      return false;
    } catch (error) {
      console.error('Contact enrichment error:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to look up contact details",
        variant: "destructive",
      });
      return false;
    } finally {
      setEnrichingProspectId(null);
    }
  };

  return { enrichProspect, enrichingProspectId };
};
