import { Table, TableBody } from "@/components/ui/table";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { paginate, readPageSize, togglePageSelection, type PageSize } from "@/lib/pagination";
import ProspectPagination from "./ProspectPagination";
import EditProspectForm from "./EditProspectForm";
import ProspectTableHeader from "./ProspectTableHeader";
import ProspectTableRow from "./ProspectTableRow";
import type { Prospect } from "@/types/prospects";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { addProspectsToCalls } from "@/services/callsFromProspects";
import { getCurrentUser } from "@/services/userService";
import { describeSalesforceSend, sendProspectsToSalesforce } from "@/services/salesforce";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ProspectsTableProps {
  prospects: Prospect[];
  onUpdate: () => void;
  resetKey?: string;
  onSentToSalesforce?: (sentIds: string[]) => void;
  onSelectionChange?: (selectedIds: Set<string>) => void;
}

type SortConfig = {
  key: keyof Prospect;
  direction: 'asc' | 'desc';
} | null;

const ProspectsTable = ({ prospects, onUpdate, onSentToSalesforce, onSelectionChange, resetKey }: ProspectsTableProps) => {
  const [editingProspect, setEditingProspect] = useState<Prospect | null>(null);
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [salesforceProspect, setSalesforceProspect] = useState<Prospect | null>(null);

  const [params, setParams] = useSearchParams();
  const [pageSize, setPageSize] = useState<PageSize>(() => {
    try { return readPageSize(localStorage.getItem("prospect-page-size")); } catch { return 50; }
  });
  const requestedPage = Number(params.get("page") || 1);
  const changePage = useCallback((page: number) => {
    setParams(prev => { const next = new URLSearchParams(prev); next.set("page", String(page)); return next; }, { replace: true });
  }, [setParams]);

  const previousResetKey = useRef(resetKey);

  useEffect(() => {
    const valid = new Set(prospects.map(p => p.id));
    setSelectedIds(prev => {
      const next = new Set([...prev].filter(id => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [prospects]);

  useEffect(() => { onSelectionChange?.(selectedIds); }, [selectedIds, onSelectionChange]);

  const updateSelection = useCallback((newSet: Set<string>) => {
    setSelectedIds(newSet);
    onSelectionChange?.(newSet);
  }, [onSelectionChange]);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [onSelectionChange]);

  const handleSort = (key: keyof Prospect) => {
    changePage(1);
    setSortConfig(current => {
      if (current?.key === key) {
        return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  };

  const sortedProspects = useMemo(() => [...prospects].sort((a, b) => {
    if (!sortConfig) return 0;
    const { key, direction } = sortConfig;
    let aValue = a[key];
    let bValue = b[key];
    if (aValue === null) aValue = '';
    if (bValue === null) bValue = '';
    if (key === 'rating' || key === 'review_count') {
      aValue = Number(aValue) || 0;
      bValue = Number(bValue) || 0;
    }
    if (key === 'last_contact') {
      aValue = new Date(aValue as string).getTime();
      bValue = new Date(bValue as string).getTime();
    }
    if (aValue < bValue) return direction === 'asc' ? -1 : 1;
    if (aValue > bValue) return direction === 'asc' ? 1 : -1;
    return 0;
  }), [prospects, sortConfig]);

  const pagination = paginate(sortedProspects, requestedPage, pageSize);
  useEffect(() => {
    if (previousResetKey.current !== resetKey) {
      previousResetKey.current = resetKey;
      setSelectedIds(new Set());
      changePage(1);
    } else if (requestedPage !== pagination.page) {
      changePage(pagination.page);
    }
  }, [resetKey, requestedPage, pagination.page, changePage]);
  // All remains available, but append small batches so the controls stay usable.
  const [allVisibleCount, setAllVisibleCount] = useState(50);
  useEffect(() => {
    if (pageSize !== "all") { setAllVisibleCount(50); return; }
    if (allVisibleCount >= sortedProspects.length) return;
    const frame = requestAnimationFrame(() => setAllVisibleCount(n => Math.min(n + 50, sortedProspects.length)));
    return () => cancelAnimationFrame(frame);
  }, [pageSize, allVisibleCount, sortedProspects.length]);
  const visibleRows = pageSize === "all" ? pagination.rows.slice(0, allVisibleCount) : pagination.rows;
  const handleToggleAll = () => updateSelection(togglePageSelection(selectedIds, pagination.rows.map(p => p.id)));
  const changeSize = (size: PageSize) => {
    setPageSize(size);
    try { localStorage.setItem("prospect-page-size", String(size)); } catch { /* display preference only */ }
    changePage(1);
  };
  const pageControls = (position: "top" | "bottom") => (
    <ProspectPagination {...pagination} size={pageSize} position={position} onPageChange={changePage} onSizeChange={changeSize} />
  );

  const handleDelete = useCallback(async (id: string) => {
    try {
      const { error } = await supabase.from('prospects').delete().eq('id', id);
      if (error) throw error;
      toast({ title: "Success", description: "Prospect deleted successfully" });
      onUpdate();
    } catch (error) {
      console.error('Error deleting prospect:', error);
      toast({ title: "Error", description: "Failed to delete prospect", variant: "destructive" });
    }
  }, [onUpdate]);

  const handleAddToCalls = useCallback(async (prospect: Prospect) => {
    const user = await getCurrentUser();
    if (!user?.id) {
      toast({ title: "Error", description: "Please log in", variant: "destructive" });
      return;
    }
    const res = await addProspectsToCalls([prospect], user.id);
    if (res.added > 0) {
      toast({ title: "Added to Calls Report", description: `${prospect.business_name} is on this week's list.` });
    } else if (res.duplicates > 0) {
      toast({ title: "Already on list", description: `${prospect.business_name} is already on this week's Calls Report.` });
    } else {
      toast({ title: "Error", description: "Failed to add to Calls Report", variant: "destructive" });
    }
  }, []);

  const confirmSendToSalesforce = async () => {
    const prospect = salesforceProspect;
    setSalesforceProspect(null);
    if (!prospect) return;
    const res = await sendProspectsToSalesforce([prospect.id]);
    if (res.sent > 0) {
      toast({ title: "Sent to Salesforce", description: `${prospect.business_name} was sent as a Lead.` });
      if (onSentToSalesforce) onSentToSalesforce(res.sentIds);
      else onUpdate();
    } else if (res.skipped > 0) {
      toast({ title: "Already sent", description: `${prospect.business_name} was already sent to Salesforce.` });
      onUpdate();
    } else {
      toast({ title: "Not sent", description: describeSalesforceSend(res), variant: "destructive" });
    }
  };

  const allSelected = pagination.rows.length > 0 && pagination.rows.every(p => selectedIds.has(p.id));
  const someSelected = pagination.rows.some(p => selectedIds.has(p.id)) && !allSelected;

  return (
    <div className="bg-white rounded-lg shadow overflow-hidden">
      {editingProspect && (
        <EditProspectForm
          prospect={editingProspect}
          onClose={() => setEditingProspect(null)}
          onSuccess={() => { setEditingProspect(null); onUpdate(); }}
        />
      )}
      <AlertDialog open={!!salesforceProspect} onOpenChange={(open) => { if (!open) setSalesforceProspect(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send to Salesforce</AlertDialogTitle>
            <AlertDialogDescription>
              Send {salesforceProspect?.business_name} to Salesforce as a Lead? Its status will change to "Sent to SF".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmSendToSalesforce}>Send</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {pageControls("top")}
      {pageSize === "all" && allVisibleCount < sortedProspects.length && (
        <p role="status" className="px-3 pb-2 text-xs text-muted-foreground">Displaying all prospects… {Math.min(allVisibleCount, sortedProspects.length)} of {sortedProspects.length}</p>
      )}
      <div className="overflow-x-auto">
        <Table className="min-w-[1200px]">
          <ProspectTableHeader
            onSort={handleSort}
            sortConfig={sortConfig}
            allSelected={allSelected}
            someSelected={someSelected}
            onToggleAll={handleToggleAll}
          />
          <TableBody>
            {visibleRows.map((prospect) => (
              <ProspectTableRow
                key={prospect.id}
                prospect={prospect}
                onEdit={setEditingProspect}
                onDelete={handleDelete}
                onUpdate={onUpdate}
                isSelected={selectedIds.has(prospect.id)}
                onToggleSelect={handleToggleSelect}
                onAddToCalls={handleAddToCalls}
                onSendToSalesforce={setSalesforceProspect}
              />
            ))}
          </TableBody>
        </Table>
      </div>
      {pageControls("bottom")}
    </div>
  );
};

export default ProspectsTable;
