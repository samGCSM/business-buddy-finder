
import { Button } from "@/components/ui/button";
import BulkUploadProspects from "./BulkUploadProspects";
import { PlusCircle, Download, MapPin, Trash2, Zap, Search, Phone, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { generateSpreadsheet } from "@/utils/exportData";
import type { Prospect } from "@/types/prospects";
import type { User } from "@/types/user";
import TerritoryManager from "./TerritoryManager";
import UserProspectFilter from "./UserProspectFilter";
import { useNavigate } from "react-router-dom";
import { useBulkEmailEnrichment } from "@/hooks/useBulkEmailEnrichment";
import { needsContactLookup } from "@/services/contactEnrichment";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { addProspectsToCalls } from "@/services/callsFromProspects";
import { getCurrentUser } from "@/services/userService";
import { describeSalesforceSend, isSentToSalesforce, sendProspectsToSalesforce } from "@/services/salesforce";
import { useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface ProspectHeaderProps {
  onAddClick: () => void;
  onBulkUploadSuccess: () => void;
  onSentToSalesforce?: (sentIds: string[]) => void;
  prospects: Prospect[];
  selectedProspects: Prospect[];
  showAddButton?: boolean;
  userId?: number;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  selectedTerritory?: string;
  onTerritoryChange?: (territory: string) => void;
  territories?: string[];
  userRole?: 'admin' | 'supervisor' | 'user' | null;
  supervisedUsers?: User[];
  currentUser?: User | null;
  onUserSelect?: (userId: number) => void;
}

const ProspectHeader = ({ 
  onAddClick, 
  onBulkUploadSuccess, 
  onSentToSalesforce,
  prospects,
  selectedProspects,
  showAddButton = true,
  userId,
  searchQuery = "",
  onSearchChange,
  selectedTerritory = "all",
  onTerritoryChange,
  territories = [],
  userRole,
  supervisedUsers = [],
  currentUser,
  onUserSelect
}: ProspectHeaderProps) => {
  const navigate = useNavigate();
  const { isEnriching, progress, enrichProspects } = useBulkEmailEnrichment();

  const [isSendingToSalesforce, setIsSendingToSalesforce] = useState(false);

  const hasSelection = selectedProspects.length > 0;
  const actionProspects = hasSelection ? selectedProspects : prospects;

  const handleExport = () => {
    generateSpreadsheet(actionProspects);
  };

  const handleMapView = () => {
    const mappable = actionProspects.filter(p => p.business_address);
    navigate('/prospects/map', { state: { prospects: mappable } });
  };

  const handleDeleteSelected = async () => {
    if (!hasSelection) return;
    try {
      const ids = selectedProspects.map(p => p.id);
      const { error } = await supabase
        .from('prospects')
        .delete()
        .in('id', ids);
      if (error) throw error;
      toast({ title: "Success", description: `Deleted ${ids.length} prospect(s)` });
      onBulkUploadSuccess();
    } catch (error) {
      console.error('Error deleting prospects:', error);
      toast({ title: "Error", description: "Failed to delete prospects", variant: "destructive" });
    }
  };

  const handleBulkEnrich = () => {
    enrichProspects(actionProspects, onBulkUploadSuccess);
  };

  const handleBulkAddToCalls = async () => {
    if (!hasSelection) return;
    const user = await getCurrentUser();
    if (!user?.id) {
      toast({ title: "Error", description: "Please log in", variant: "destructive" });
      return;
    }
    const res = await addProspectsToCalls(selectedProspects, user.id);
    const parts: string[] = [];
    if (res.added) parts.push(`${res.added} added`);
    if (res.duplicates) parts.push(`${res.duplicates} already on list`);
    if (res.failed) parts.push(`${res.failed} failed`);
    toast({
      title: res.added > 0 ? "Added to Calls Report" : "No changes",
      description: parts.join(", ") || "Nothing to add",
      variant: res.failed > 0 && res.added === 0 ? "destructive" : "default",
    });
  };

  const salesforceReady = selectedProspects.filter(p => !isSentToSalesforce(p.status));

  const handleBulkSendToSalesforce = async () => {
    if (salesforceReady.length === 0) return;
    setIsSendingToSalesforce(true);
    try {
      const res = await sendProspectsToSalesforce(salesforceReady.map(p => p.id));
      toast({
        title: res.sent > 0 ? "Sent to Salesforce" : "Not sent",
        description: describeSalesforceSend(res),
        variant: res.failed > 0 && res.sent === 0 ? "destructive" : "default",
      });
      if (res.sent > 0 && onSentToSalesforce) onSentToSalesforce(res.sentIds);
      else if (res.sent > 0 || res.skipped > 0) onBulkUploadSuccess();
    } finally {
      setIsSendingToSalesforce(false);
    }
  };

  const mappableCount = actionProspects.filter(p => p.business_address).length;
  const enrichableCount = actionProspects.filter(needsContactLookup).length;

  return (
    <div className="space-y-4 mb-6">
      {/* Row 1: Filters */}
      <div className="flex items-center gap-4 flex-wrap">
        {(userRole === 'admin' || userRole === 'supervisor') && supervisedUsers.length > 0 && (
          <UserProspectFilter 
            users={supervisedUsers}
            onUserSelect={onUserSelect}
            currentUser={currentUser ?? null}
          />
        )}
        <Select value={selectedTerritory} onValueChange={(v) => onTerritoryChange?.(v)}>
          <SelectTrigger aria-label="Filter by Area" className="w-full sm:w-[200px]">
            <SelectValue placeholder="Filter by Area" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Areas</SelectItem>
            {territories.map((territory) => (
              <SelectItem key={territory} value={territory}>
                {territory}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Row 2: Actions + Search */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-4 flex-wrap">
          {showAddButton && (
            <Button onClick={onAddClick} className="gap-2">
              <PlusCircle className="h-4 w-4" />
              Add Prospect
            </Button>
          )}
          {userId && <TerritoryManager userId={userId} />}
          <div className="relative w-full sm:w-auto">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search prospects..."
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              className="pl-8 w-full sm:w-[220px]"
            />
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <BulkUploadProspects onSuccess={onBulkUploadSuccess} />

          <Button
            variant="outline"
            onClick={handleBulkEnrich}
            className="gap-2 text-xs sm:text-sm"
            disabled={isEnriching || enrichableCount === 0}
          >
            <Zap className="h-4 w-4" />
            <span className="hidden sm:inline">
              {isEnriching
                ? `Enriching ${progress.current}/${progress.total}...`
                : hasSelection
                  ? `Enrich (${enrichableCount})`
                  : `Enrich All${enrichableCount > 0 ? ` (${enrichableCount})` : ''}`
              }
            </span>
            <span className="sm:hidden">
              {isEnriching ? `${progress.current}/${progress.total}` : `Enrich`}
            </span>
          </Button>

          <Button variant="outline" onClick={handleMapView} className="gap-2 text-xs sm:text-sm">
            <MapPin className="h-4 w-4" />
            <span className="hidden sm:inline">{hasSelection ? `Map (${mappableCount})` : `Map These (${mappableCount})`}</span>
            <span className="sm:hidden">Map</span>
          </Button>

          <Button variant="outline" onClick={handleExport} className="gap-2 text-xs sm:text-sm">
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">{hasSelection ? `Export (${selectedProspects.length})` : 'Export All'}</span>
            <span className="sm:hidden">Export</span>
          </Button>

          {hasSelection && (
            <Button
              variant="outline"
              onClick={handleBulkAddToCalls}
              className="gap-2 text-xs sm:text-sm bg-blue-500 text-white hover:bg-blue-600 border-blue-500"
            >
              <Phone className="h-4 w-4" />
              <span className="hidden sm:inline">Add to Calls ({selectedProspects.length})</span>
              <span className="sm:hidden">Calls</span>
            </Button>
          )}

          {hasSelection && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  className="gap-2 text-xs sm:text-sm bg-sky-600 text-white hover:bg-sky-700 hover:text-white border-sky-600"
                  disabled={isSendingToSalesforce || salesforceReady.length === 0}
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {isSendingToSalesforce ? "Sending..." : `Send to Salesforce (${salesforceReady.length})`}
                  </span>
                  <span className="sm:hidden">SF</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Send to Salesforce</AlertDialogTitle>
                  <AlertDialogDescription>
                    Send {salesforceReady.length} selected prospect(s) to Salesforce as Leads? Their status will change to "Sent to SF".
                    {selectedProspects.length > salesforceReady.length &&
                      ` ${selectedProspects.length - salesforceReady.length} already sent will be skipped.`}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleBulkSendToSalesforce}>Send</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}

          {hasSelection && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="gap-2 text-xs sm:text-sm">
                  <Trash2 className="h-4 w-4" />
                  <span className="hidden sm:inline">Delete ({selectedProspects.length})</span>
                  <span className="sm:hidden">{selectedProspects.length}</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete Prospects</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete {selectedProspects.length} selected prospect(s)? This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeleteSelected} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProspectHeader;
