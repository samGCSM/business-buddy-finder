# Click-and-drag scrolling for wide lists

## Goal
Let users move wide lists sideways from wherever they are reading, without going to the top or bottom scrollbar. Apply this consistently to all wide lists.

## Changes
1. Add click-and-hold dragging on ordinary table cells. Dragging left reveals columns to the right; dragging right returns to earlier columns.
2. Enable the gesture only when the list is wider than its visible space. Show a grab cursor on draggable areas and a grabbing cursor while dragging.
3. Keep buttons, links, checkboxes, dropdowns, editable fields, sorting and row actions working normally. Ignore drag starts on interactive controls, require a small horizontal movement before starting a drag, and prevent accidental clicks after a drag.
4. Keep normal vertical page scrolling, trackpad scrolling, touch swiping and existing scrollbars available. Disable text selection only during an active drag; allow normal text selection using Shift while dragging.
5. Preserve dense layouts, current column widths and the no-sticky-columns rule. No changes to records, permissions or list actions.

## Technical details
- Create reusable horizontal drag behavior for scroll containers.
- Connect it to the main scrolling container in `src/components/ui/table.tsx`, which is used by Prospect List, Calls Report, Accounts, import tables and dashboard metrics.
- Connect the same behavior to `src/components/users/UserTable.tsx`, which renders its own table rather than the shared one.
- Keep top and bottom scrollbar positions synchronized. Size the shared top scrollbar to the actual table width instead of the current fixed 200% spacer, so it represents the same scrolling range.
- Handle pointer release, cancellation and leaving the list cleanly, without leaving the cursor or selection stuck.
- Inspect any other native table lists before implementation and apply the same behavior where horizontal scrolling is present.

## Verification
- Add small Bun tests for drag activation threshold, horizontal movement, interactive-control exclusions and cleanup rules.
- Check the running app with a long, wide list: drag from mid-list in both directions, confirm scrollbars stay aligned, and verify a simple click does not scroll.
- Verify checkboxes, sorting, links, dropdowns and action buttons still work without starting a drag.
- Check lists that fit the screen, vertical scrolling, touch behavior and resizing.
- Confirm the latest app checks pass. If signed-in lists cannot be exercised with available access, report that limitation explicitly.
