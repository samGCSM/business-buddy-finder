# Refresh fix, remove from Calls Report, and Territory -> Area

## 1. "Page not found" when refreshing

The error text comes from Netlify, so this affects the copy of the app hosted there. Any page other than the home page (Prospects, Calls Report, Search, and so on) fails on refresh because Netlify looks for a real file at that address and finds none.

Fix: add a small hosting rule file that tells Netlify to always serve the app and let it open the right page. After this is in place and the Netlify site redeploys, refreshing on any page will work. Nothing changes for the lovable.app address.

## 2. Remove a prospect from this week's Calls Report

- On the Calls Report, every row that was added from the Prospect list gets a remove (trash) button at the far right.
- Clicking it asks for confirmation ("Remove <business> from this week's calls? Notes logged on this call will also be removed."), then takes it off the list and refreshes the tiles at the top.
- The prospect itself stays untouched in the Prospect list and can be added back to the Calls Report at any time.
- Regular imported customer accounts do not get the button; only prospect-added rows do.

## 3. Rename Territory to Area (Prospect side)

Change the wording everywhere the prospect grouping is shown:

- Prospect table column header: Territory -> Area
- Filter dropdown on Prospect and Prospect Map: "Filter by Area", "All Areas"
- "Manage Territories" button and popup -> "Manage Areas", including "Enter new area name" and "Loading areas..."
- Edit/Add prospect form: label "Area", placeholder "Select an area"
- Row dropdown placeholder: "Select an area"
- Messages: "Area added successfully", "Area updated successfully", "Area with this name already exists", "Failed to load areas", etc.
- Excel export column: "Area"

Left as "Territory" on purpose:

- The Calls Report, Accounts, and Import screens, where Territory means the salesperson's actual sales territory (and matches the "Territory Final" column in the import spreadsheet).
- The "Out of Territory" prospect status.

If these should also change, say so and they will be included.

## Technical details

- Add `public/_redirects` containing `/*  /index.html  200` (Netlify SPA fallback). No router changes.
- New `removeProspectFromCalls(taskId, accountId)` in `src/services/callsFromProspects.ts`:
  - delete the `call_tasks` row (its `call_notes` cascade via the existing foreign key);
  - set the linked `accounts` row `active = false`. This is required because `roll_over_and_seed_week` re-creates a task for any active account with no tasks, which would otherwise bring the row straight back on the next load.
  - `addProspectsToCalls` sets `active = true` again when it finds an existing `PR-` account, so re-adding works.
- `useThisWeekCalls.ts`: also select `account.source` so the row can tell prospect-added entries apart (`source = 'prospect'`).
- `CallsThisWeek.tsx`: new trailing column with a Trash2 button and an AlertDialog confirmation; calls `refreshAll()` afterwards. Update the empty-state `colSpan`.
- Add a small test for the remove rule (task deleted, account deactivated, prospect row not touched) if a test setup exists; otherwise verify in the browser.
- Territory -> Area is copy-only: `ProspectTableHeader.tsx`, `ProspectHeader.tsx`, `TerritoryManager.tsx`, `TerritorySelectCell.tsx`, `BusinessInfoFields.tsx`, `MapFilterControls.tsx`, `useTerritories.ts`, `useTerritorySelect.ts`, `exportData.ts`. Database columns, table names, file names and variable names stay as `territory`.
- Save the "Area" naming preference to project memory.
