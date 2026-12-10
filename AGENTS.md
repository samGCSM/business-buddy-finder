
## Auth and data access
- Sign-in is Supabase Auth (`signInWithPassword`); `public.users.auth_user_id` links the app user row. Why: RLS needs a real session.
- `localStorage.currentUser` is a display cache only; never use it as an authorization check. Why: it is client-editable.
- Every table policy is `TO authenticated` and built from `current_user_id()`, `can_access_user(user_id)`, `is_app_manager()`, `is_app_admin()`. Why: one definition of own/team/admin scope.
- Roles stay on `users.type`/`role`, protected by column-level grants (clients may only update name and activity counters). Why: existing data model; role changes go through the `admin-users` edge function.
- Creating users, role/supervisor changes, setting another user's password and deleting users go through `supabase/functions/admin-users` (via `src/services/adminUsers.ts`). Why: needs the service role and Auth admin API.
- SECURITY DEFINER RPCs must check the caller with the helpers above, never trust id/role parameters. Why: parameters come from the browser.
- Cross-user notifications use the `send_notification` RPC. Why: users cannot write other users' notification rows.
- Session max age lives in `src/lib/session.ts`. Why: single place for the expiry rule.
- Tests: Bun's built-in runner (`bun test`), importing from `bun:test`; no Vitest/jsdom packages. Why: Vitest versions compatible with Vite 5 carry a critical advisory. Test files are excluded from `tsconfig.app.json`.

## Contact enrichment
- All lookups go through `src/services/contactEnrichment.ts` → `enrich-prospect-contact` edge function, a waterfall that stops at the first email: LeadOcean (`enrichment.ts`), then the free site scan (`websiteScanner.ts`), then the AI read (`ai.ts`). Why: one place for the fill-blanks-only rule and cost order; company main lines never populate owner_phone; `enrich-prospect-email` (Hunter) is kept but unused.
- Server-side page fetches go through `createPageFetcher` only. Why: every hop is checked for public http(s) hosts, with size and time caps.
- AI calls use the Lovable AI Gateway SDK with a non-OpenAI model, receive public page text only, and their answer must pass `acceptAiEmail`. Why: privacy rule, and model output is untrusted.

## Calls Report contact details
- Phone and account details come from the prospect linked by `accounts.prospect_id` (set in `src/services/callsFromProspects.ts`), with display rules in `src/lib/callContact.ts`. Why: accounts hold no contact fields, and matching by customer number is fragile.

## List scrolling
- Use `useHorizontalDragScroll` on table scroll containers (shared Table and native lists), with rules in `src/lib/horizontalDrag.ts`; keep touch scrolling native and exclude interactive controls. Why: consistent sideways dragging without breaking list actions.

## User list statistics
- Load Users through `getUsers` with the `user_stats` aggregate view; `useUserData` owns the account-scoped query and mutation refreshes. Why: raw user rows have no statistics and must never replace totals with zero.

## Salesforce hand-off
- Address splitting stays in the webhook payload builder and preserves the full address; unrecognised formats must not invent locality fields. Why: both send actions share reliable mappings without changing stored addresses.
- Leads go through `src/services/salesforce.ts` → `send-prospects-to-salesforce` edge function, which posts each prospect to the Zapier webhook in the `ZAPIER_SALESFORCE_WEBHOOK_URL` secret and sets the sent status server-side; field mapping lives in its `payload.ts`. Why: the webhook link stays private, the caller's RLS decides which prospects can be sent, and already-sent prospects are skipped in one place.
- Lead Owner comes from `users.salesforce_user_id`, sent as `salesperson_salesforce_id` (blank when missing or malformed); it is changed only by admins through `admin-users`. Why: Salesforce identifies owners by User ID, not name, and a bad owner rejects the Lead.

## Prospect List pagination
- Filter and sort the entire loaded list before paginating; bulk selection spans pages but the header checkbox only toggles visible rows. Why: paging must not narrow search, export or bulk actions.
- Load prospects with stable ordered batches via `loadAllPages` and discard older in-flight loads. Why: avoid the 1,000-row cap and cross-user stale results.
- Notes buttons share one notification subscription per app user and release it on unmount; callbacks read current open state. Why: paging must not leak channels or attach callbacks to an already-subscribed channel.
