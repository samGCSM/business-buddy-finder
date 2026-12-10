
import { TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Zap } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useEmailEnrichment } from "@/hooks/useEmailEnrichment";
import { Prospect } from "@/types/prospects";
import { needsContactLookup } from "@/services/contactEnrichment";

interface ProspectEmailCellProps {
  prospect: Prospect;
  onUpdate: () => void;
}

const ProspectEmailCell = ({ prospect, onUpdate }: ProspectEmailCellProps) => {
  const { enrichProspect, enrichingProspectId } = useEmailEnrichment();

  const handleEnrichEmail = async () => {
    if (await enrichProspect(prospect)) onUpdate();
  };

  const isLoading = enrichingProspectId === prospect.id;
  const hasValidEmail = prospect.email && prospect.email.includes('@');

  return (
    <TableCell className="px-6 py-4 whitespace-nowrap text-sm">
      <div className="flex items-center gap-2">
        <span>{hasValidEmail ? prospect.email : '-'}</span>
        {needsContactLookup(prospect) && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleEnrichEmail}
                  disabled={isLoading}
                  className="ml-2 h-8 w-8 p-0"
                >
                  <Zap className="h-4 w-4" />
                  <span className="sr-only">Find email and contact</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Find email and owner contact (LeadOcean, then their website)</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
    </TableCell>
  );
};

export default ProspectEmailCell;
