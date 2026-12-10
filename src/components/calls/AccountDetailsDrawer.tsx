import type { ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import type { CallTaskRow } from "@/hooks/useThisWeekCalls";
import { STATUS_OPTIONS } from "./StatusSelect";
import { mapsHref, present, telHref, websiteHref } from "@/lib/callContact";

interface Props {
  task: CallTaskRow | null;
  onOpenChange: (open: boolean) => void;
}

const linkClass = "underline underline-offset-2 decoration-muted-foreground/50 hover:decoration-foreground break-words";

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[8.5rem_1fr] gap-2 py-1.5 border-b last:border-b-0 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words">{children || "—"}</dd>
  </div>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">{title}</h4>
    <dl className="border rounded-lg px-3">{children}</dl>
  </section>
);

const Phone = ({ value }: { value?: string | null }) => {
  const phone = present(value);
  return phone ? <a className={linkClass} href={telHref(phone)}>{phone}</a> : null;
};

const Email = ({ value }: { value?: string | null }) => {
  const email = present(value);
  return email ? <a className={linkClass} href={`mailto:${email}`}>{email}</a> : null;
};

const AccountDetailsDrawer = ({ task, onOpenChange }: Props) => {
  const account = task?.account;
  const prospect = account?.prospect;
  const address = present(prospect?.business_address);
  const website = present(prospect?.website);
  const accountNotes = present(account?.notes);
  const prospectNotes = present(prospect?.notes);
  const callStatus = STATUS_OPTIONS.find((o) => o.value === task?.status)?.label || task?.status;
  const rating = Number(prospect?.rating) || 0;
  const reviews = Number(prospect?.review_count) || 0;

  return (
    <Sheet open={!!task} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{account?.account_name || "Account"}</SheetTitle>
          <SheetDescription>Customer # {account?.customer_number || "—"}</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 mt-4">
          {prospect ? (
            <>
              <Section title="Contact">
                <Field label="Business phone"><Phone value={prospect.phone_number} /></Field>
                <Field label="Business email"><Email value={prospect.email} /></Field>
                <Field label="Owner">{present(prospect.owner_name)}</Field>
                <Field label="Owner phone"><Phone value={prospect.owner_phone} /></Field>
                <Field label="Owner email"><Email value={prospect.owner_email} /></Field>
                <Field label="Address">
                  {address && (
                    <a className={linkClass} href={mapsHref(address)} target="_blank" rel="noopener noreferrer">{address}</a>
                  )}
                </Field>
                <Field label="Website">
                  {website && (
                    <a className={linkClass} href={websiteHref(website)} target="_blank" rel="noopener noreferrer">{website}</a>
                  )}
                </Field>
              </Section>
              <Section title="Prospect">
                <Field label="Area">{present(prospect.territory) || present(task?.territory)}</Field>
                <Field label="Status">{present(prospect.status)}</Field>
                <Field label="Priority">{present(prospect.priority)}</Field>
                <Field label="Rating">{rating > 0 ? `${rating} (${reviews} reviews)` : null}</Field>
                <Field label="Notes">
                  {prospectNotes && <span className="whitespace-pre-wrap">{prospectNotes}</span>}
                </Field>
              </Section>
            </>
          ) : (
            <Section title="Account">
              <Field label="Region">{present(account?.region)}</Field>
              <Field label="Area">{present(account?.territory) || present(task?.territory)}</Field>
              <Field label="Notes">
                {accountNotes && <span className="whitespace-pre-wrap">{accountNotes}</span>}
              </Field>
            </Section>
          )}
          <Section title="This week's call">
            <Field label="Call status">{callStatus}</Field>
            <Field label="Call priority">
              {task && <Badge variant={task.priority === "urgent" ? "destructive" : "secondary"}>{task.priority}</Badge>}
            </Field>
            <Field label="Rollover">{task && task.rollover_count > 0 ? `×${task.rollover_count}` : "None"}</Field>
          </Section>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default AccountDetailsDrawer;
