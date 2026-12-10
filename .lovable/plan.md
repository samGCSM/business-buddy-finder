# Prospect List: pages of 25 / 50 / 100 / All

## Goal
Make the Prospect List fast with large lists by showing 50 prospects at a time by default, with page controls and a dropdown to show 25, 50, 100 or All.

## What I confirmed
- The list loads every prospect of the chosen person and draws all of them at once. The largest list today is 972 prospects (Sam Admin); the next are 306, 191 and 178.
- The data itself is small (about 270 KB for the 972 rows), so the delay comes from drawing 900+ rows on screen, each with its own dropdowns, buttons and notes. It is not the database being slow.
- Search, the Area filter, column sorting, Excel export and the map all work on the full loaded list today.
- The list is fetched in one request, which stops at 1,000 rows. At 972, the largest list is close to silently losing rows.

## Changes
1. Pages
   - Show 50 prospects per page by default.
   - Below the list (and repeated above it): "Showing 51–100 of 972", Previous / Next, first / last page, and a page number picker.
   - A "Rows per page" dropdown with 25, 50, 100 and All. The choice is remembered on that computer for next time.
   - "All" behaves as today (everything on one page) for anyone who wants it.
2. Search, filter and sort keep covering everything
   - Searching, filtering by Area and sorting a column still apply to the whole list, not just the visible page; the result is then split into pages.
   - Changing the search, Area, sort, person or rows per page returns to page 1.
   - After editing, deleting or sending a prospect, the list stays on the same page (moving back one page only if that page no longer exists).
3. Selecting prospects
   - The checkbox in the heading selects or clears the prospects on the current page.
   - Ticks are kept when moving between pages, so prospects from several pages can be sent to Salesforce, added to Calls, mapped or exported together. The existing "(N)" counts on those buttons show how many are selected in total.
   - Selection still clears when the search, Area or person changes.
4. Lists over 1,000
   - Load the list in batches so nothing is cut off once a person passes 1,000 prospects.

## Technical details
- New `src/lib/pagination.ts`: `PAGE_SIZES = [25, 50, 100, 'all']`, default 50, `paginate(items, page, size)` returning the slice, page count, clamped page and the from/to numbers; with a Bun test (default 50, last partial page, clamping after deletes, "all", empty list).
- `ProspectsTable.tsx`: sort the full list, then render only the current page slice; header checkbox works on the page slice; selection kept in a Set across pages and pruned to ids still in the filtered list (replacing the current "clear when length changes" effect). Memoise the sorted list.
- New `src/components/prospects/ProspectPagination.tsx` using the existing shadcn Select and Button, kept compact to match the high-density layout.
- Page number in the URL (`?page=`) via `useSearchParams`; rows-per-page in `localStorage` (a display preference only).
- `Prospects.tsx` `fetchProspects`: loop with `.range()` in batches of 1,000, ordered by `created_at` then `id` for stable batches.
- No database changes. Sideways drag scrolling and the no-sticky-columns rule are untouched.
- Memory: save the paging rule (default 50; options 25/50/100/All; search, filter and sort cover the whole list).

## Verification
- Tests for the paging rule.
- Browser check with 972 sample rows: 50 rows shown by default, counts and page buttons correct, switching to 25/100/All, search and sort covering all rows, select-on-page plus selection kept across pages, delete on the last page.
- Compare how long the list takes to appear before and after with the same sample rows.

## Optional ideas
- Apply the same paging to the Calls Report and Users lists.
- Load only one page at a time from the database. Not needed at the current size, and it would mean moving search, sorting, export and the map to the database as well.
