# Current tasks

- [x] Enrichment waterfall: LeadOcean, then free website email scan, then small AI read; tested on 24 real prospect sites (13 emails found free).

- [x] Prospect List: default 50 rows, 25/50/100/All dropdown, page controls, global filtering/sorting and cross-page selection; load past 1,000 rows.

- [x] Calls Report: Phone column replaces Last Sale, heading reads Area, account name opens a details panel (accounts linked to prospects via `accounts.prospect_id`).

- [x] Keep Users prospect totals accurate through loading, adding, editing, and deletion/reassignment; regression tests and controlled browser checks passed. Real signed-in verification is unavailable here.

- [x] Status label shows "Sent to SF" right after a send, without a page refresh.

- [x] Salesforce ID per team member (admin-editable in Users), sent to Zapier as `salesperson_salesforce_id` for Lead Owner; Pratt Stubbs set.

- [x] Send separate street, city, state, and ZIP fields to Zapier for Salesforce, preserving the full address.

- [x] Send to Salesforce: row button and bulk button on Prospect List, sent through Zapier, status becomes "Sent to SF".
- [ ] Waiting on user: add the Zapier webhook link as `ZAPIER_SALESFORCE_WEBHOOK_URL` in Supabase Edge Function secrets, then finish the Salesforce step of the Zap.
