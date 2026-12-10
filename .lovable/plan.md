# Fix prospect totals on Users

## Confirmed cause

The prospect records and existing `user_stats` view return real totals: Pratt has 63, Dawn has 178, and Diane has 191 at the time checked. The preview's statistics request also returned these nonzero totals successfully.

Users has two loading paths. `useUserData` attaches statistics, while `getUsers` returns only user details. Initial loading, adding a user, and refreshing after deletion/reassignment can replace the list with rows that have no statistics. The Total Prospects cells and sorting then treat missing statistics as zero. The captured requests show this exact sequence after a user deletion/reassignment.

Row-level security is enabled on prospects and users. The statistics view uses `security_invoker=true`, preserving the caller's access rules. No access-policy or schema changes are needed for this fix.

## Changes

1. Make `getUsers` return user details together with the existing statistics, matched by user ID. Use the view's aggregate counts rather than downloading prospect records, so totals are not capped at 1,000 prospects.
2. Make `useUserData` use that same loader. Keep initial loading, adding users, and deletion/reassignment refreshes consistent, with no second competing implementation that drops statistics.
3. Use the existing view's saved-search totals and 30-day search activity alongside prospect totals, removing the extra raw saved-search counting request from the hook.
4. If a statistics request fails, report the loading failure and preserve the last successful list rather than replacing it with apparent zeros. Preserve current names, Salesforce IDs, sorting, filters, editing controls, and compact layout.
5. Guard overlapping asynchronous refreshes so an older response cannot overwrite newer totals. Keep subscription cleanup safe without adding prospect realtime subscriptions or broadening access.

## Verification

- Add Bun regression tests for matching statistics by ID regardless of row order, preserving nonzero totals on repeated loads, a real zero, counts above 1,000, and failed statistics loads not replacing successful data.
- Test the same loader used after adding and deleting/reassigning users, including updated recipient totals after reassignment.
- Check Users in the running app: nonzero totals appear, sorting uses those totals, and refreshes retain them. If signed-in access is unavailable, exercise the real loading/display path with controlled responses and clearly report that limitation.
- Compare available live totals with direct counts, verify administrator versus supervisor visibility where a session is available, and check the latest build result.

## Technical details

Primary files: `src/services/userService.ts`, `src/hooks/useUserData.ts`, and regression tests beside the existing service tests. Adjust `src/pages/Users.tsx` only if needed to eliminate competing loads.

Reuse `public.user_stats` and existing `UserStats`; do not modify the view, prospect ownership, permissions, dashboard metrics, or unrelated notification behavior.
