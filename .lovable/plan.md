# Show "Sent to SF" right after sending, without a refresh

## What is happening now

After a send, the status is saved correctly and the Prospect List reloads its data. The coloured status label on each row, however, remembers the status it was first shown with and ignores later changes that come from anywhere other than its own picker. So the row keeps showing the old status until the page is reloaded.

## Changes

1. Make the status label follow the prospect's saved status. Whenever the status changes (a send to Salesforce, an edit in the prospect form, a bulk action), the label's text and colour update immediately.
2. Keep the label's own picker working as today: picking a status still changes it instantly, and a custom colour picked for that label stays until the status changes again.
3. After a single-row or bulk send, mark the sent prospects "Sent to SF" on screen straight away, then reload the list in the background to confirm. The paper-plane button on those rows turns to "Already sent" at the same moment.
4. If a send fails, nothing changes on screen and the existing error message is shown.

## Technical details

- `src/components/prospects/StatusBadge.tsx`: `currentStatus` and `customColor` are initialised from the `status` prop with `useState` and never re-synced. Sync both to the prop when it changes (effect keyed on `status`), keeping local picker updates.
- `supabase/functions/send-prospects-to-salesforce` already returns `sentIds`; `src/services/salesforce.ts` drops it. Carry `sentIds` through `SalesforceSendResult` (merged across batches).
- `src/pages/Prospects.tsx`: add a handler that sets `status` to `SENT_TO_SF_STATUS` for the given ids in the `prospects` state, then calls the existing `fetchProspects`. Pass it through `ProspectContent` to `ProspectsTable` (row send) and `ProspectHeader` (bulk send) in place of the plain refetch call for these two actions.
- No database or edge function changes.

## Verification

- Add a Bun test for the helper that applies sent ids to a prospect list (only the sent ids change, to exactly "Sent to SF").
- In the browser with sample rows: change a row's status from outside the label and confirm the label text and colour update without a reload; confirm the picker still works.
- Check the build result.
