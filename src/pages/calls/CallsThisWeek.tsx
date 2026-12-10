import { useNavigate, Link } from "react-router-dom";
import { useEffect, useState } from "react";
import Header from "@/components/layout/Header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MessageSquare, Upload, Settings, Trash2 } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { removeProspectFromCalls } from "@/services/callsFromProspects";
import { useCurrentAppUser } from "@/hooks/useCurrentAppUser";
import { useCallsDashboard } from "@/hooks/useCallsDashboard";
import { useThisWeekCalls, CallTaskRow } from "@/hooks/useThisWeekCalls";
import DashboardTiles from "@/components/calls/DashboardTiles";
import StatusSelect from "@/components/calls/StatusSelect";
import NotesDrawer from "@/components/calls/NotesDrawer";
import AccountDetailsDrawer from "@/components/calls/AccountDetailsDrawer";
import { callPhone, matchesCallSearch, telHref } from "@/lib/callContact";
import AddToCallListButton from "@/components/calls/AddToCallListButton";

const CallsThisWeek = () => {
  const navigate = useNavigate();
  const { user, loading: userLoading, isAdmin, isManager } = useCurrentAppUser();
  const { data: counts, refresh: refreshDash } = useCallsDashboard(user?.id);
  const { tasks, refresh } = useThisWeekCalls(user?.id);
  const [noteTask, setNoteTask] = useState<CallTaskRow | null>(null);
  const [detailsTask, setDetailsTask] = useState<CallTaskRow | null>(null);
  const [removeTask, setRemoveTask] = useState<CallTaskRow | null>(null);
  const [removing, setRemoving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!userLoading && !user) navigate("/login", { replace: true });
  }, [user, userLoading, navigate]);

  const filtered = tasks.filter((t) => {
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (!matchesCallSearch(search, t.account)) return false;
    return true;
  });

  const refreshAll = () => { refresh(); refreshDash(); };

  const confirmRemove = async () => {
    if (!removeTask) return;
    setRemoving(true);
    try {
      await removeProspectFromCalls(removeTask.id, removeTask.account_id);
      toast({ title: "Removed from this week's calls" });
      setRemoveTask(null);
      refreshAll();
    } catch (e: any) {
      toast({ title: "Error", description: e?.message || "Could not remove", variant: "destructive" });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header isAdmin={isAdmin} onLogout={() => { localStorage.removeItem("currentUser"); navigate("/login"); }} />
      <div className="max-w-7xl mx-auto px-4 pb-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">This Week's Calls</h1>
            <p className="text-sm text-muted-foreground">
              {user?.full_name || user?.email} · {user?.territory || "No territory"}
            </p>
          </div>
          <div className="flex gap-2">
            {user && <AddToCallListButton salespersonId={user.id} onAdded={refreshAll} />}
            {(isAdmin || isManager) && (
              <>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/calls/accounts"><Settings className="h-4 w-4 mr-1" />Accounts</Link>
                </Button>
                {isAdmin && (
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/calls/import"><Upload className="h-4 w-4 mr-1" />Import</Link>
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        <DashboardTiles counts={counts} />

        <Card className="p-4">
          <div className="flex flex-wrap gap-3 mb-3">
            <Input placeholder="Search account, customer # or phone..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[100]">
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="not_called">Not Called</SelectItem>
                <SelectItem value="follow_up_needed">Follow-Up</SelectItem>
                <SelectItem value="called">Called</SelectItem>
                <SelectItem value="sold">Sold</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer #</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Rollover</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">No calls this week.</TableCell></TableRow>
                )}
                {filtered.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-mono text-xs">{t.account?.customer_number}</TableCell>
                    <TableCell className="font-medium">
                      <button
                        type="button"
                        className="text-left underline underline-offset-2 decoration-muted-foreground/50 hover:decoration-foreground"
                        title="View account details"
                        onClick={() => setDetailsTask(t)}
                      >
                        {t.account?.account_name}
                      </button>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {callPhone(t.account?.prospect) ? (
                        <a className="underline underline-offset-2 decoration-muted-foreground/50 hover:decoration-foreground" href={telHref(callPhone(t.account?.prospect))}>
                          {callPhone(t.account?.prospect)}
                        </a>
                      ) : "—"}
                    </TableCell>
                    <TableCell><StatusSelect taskId={t.id} value={t.status} onChange={refreshAll} /></TableCell>
                    <TableCell><Badge variant={t.priority === "urgent" ? "destructive" : "secondary"}>{t.priority}</Badge></TableCell>
                    <TableCell>{t.rollover_count > 0 ? <Badge variant="outline">×{t.rollover_count}</Badge> : "—"}</TableCell>
                    <TableCell className="text-xs">{t.territory || "—"}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" onClick={() => setNoteTask(t)}>
                        <MessageSquare className="h-4 w-4" />
                      </Button>
                    </TableCell>
                    <TableCell>
                      {t.account?.source === "prospect" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${t.account.account_name} from this week's calls`}
                          title="Remove from this week's calls"
                          onClick={() => setRemoveTask(t)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>

      <AlertDialog open={!!removeTask} onOpenChange={(v) => !v && setRemoveTask(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove from this week's calls?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove {removeTask?.account?.account_name} from this week's calls? Notes logged on this call will also be removed. The prospect stays in your Prospect list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); confirmRemove(); }} disabled={removing}>
              {removing ? "Removing..." : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AccountDetailsDrawer task={detailsTask} onOpenChange={(v) => !v && setDetailsTask(null)} />

      {user && (
        <NotesDrawer
          open={!!noteTask}
          onOpenChange={(v) => !v && setNoteTask(null)}
          accountId={noteTask?.account_id || null}
          callTaskId={noteTask?.id || null}
          salespersonId={user.id}
          accountName={noteTask?.account?.account_name}
          onSaved={refreshAll}
        />
      )}
    </div>
  );
};

export default CallsThisWeek;
