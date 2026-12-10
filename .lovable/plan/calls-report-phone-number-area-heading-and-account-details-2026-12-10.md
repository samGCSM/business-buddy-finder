# Calls Report: phone number, Area heading, and account details

## Goal
Make the Calls Report list more useful for calling: show the phone number in place of Last Sale, rename the Territory heading to Area, and let the user open the full details of any account from the list.

## What I confirmed
- The Calls Report list currently shows: Customer #, Account, Last Sale, Status, Priority, Rollover, Territory, Notes.
- Accounts on the list store only a name, customer number, area and an address note. They hold no phone number.
- All 4 accounts currently on the list were added from the Prospect List, and all 4 match a prospect that has a phone number. The match today relies on the customer number (built from the prospect's id), not on a real link.

## Changes
1. Phone column
   - Replace the Last Sale column with Phone.
   - Show the business phone from the matching prospect; if that is blank, show the owner's phone. "N/A" counts as blank.
   - The number is a tap-to-call link. With no number, the cell shows a dash.
   - The search box also finds accounts by phone number.
2. Area heading
   - Rename the Territory column heading to Area in the Calls Report list only.
   - The salesperson's own territory shown under the page title stays "Territory", as do the Accounts and Import screens.
3. Account details
   - The account name becomes a link that opens a side panel with everything known about the account: business name, customer number, business phone, owner name, owner phone, business and owner email, address (with a maps link), website, area, prospect status, priority, rating and reviews, and notes, plus this week's call status and rollover count.
   - Phone, email, website and address are clickable. The panel is read-only.
   - Accounts with no linked prospect show the account's own details (name, customer number, region, area, notes).
4. Remove Last Sale from the Calls Report list only. The stored date and the Accounts/Import screens are untouched.

## Technical details
- Migration: add `accounts.prospect_id uuid` referencing `prospects(id)` with `ON DELETE SET NULL`, plus an index; backfill existing rows where `customer_number = 'PR-' || left(replace(prospects.id::text,'-',''),8)`. No policy changes; prospect rows are still read under the caller's existing access rules.
- `src/services/callsFromProspects.ts`: set `prospect_id` when creating an account, and fill it in when an existing account lacks it.
- `src/hooks/useThisWeekCalls.ts`: extend the select to `account:accounts(..., notes, prospect:prospects(...contact fields))` and the `CallTaskRow` type.
- New `src/lib/callContact.ts`: `callPhone(account)` (business phone, then owner phone, N/A treated as missing) with a Bun test.
- New `src/components/calls/AccountDetailsDrawer.tsx` (Sheet, same pattern as `NotesDrawer`).
- `src/pages/calls/CallsThisWeek.tsx`: column swap, heading rename, name link, phone in search, drawer wiring.
- Memory `features/area-naming.md`: record that the Calls Report list heading is now "Area".

## Verification
- Test for the phone rule (business first, owner fallback, N/A and blank ignored).
- Browser check of the list with sample rows: Phone column present, no Last Sale, heading reads Area, clicking a name opens the details panel, status/notes/remove buttons still work, sideways dragging still works.
- Query the live data to confirm all 4 current accounts are linked and show a phone.

## Optional ideas
- A phone field on accounts themselves, so accounts imported from a spreadsheet (none exist today) can also show a number.
- An "Edit" button in the details panel that opens the prospect's edit form.
