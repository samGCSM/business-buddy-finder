# Save the team’s Salesforce IDs

## Updates

Save the supplied Salesforce ID on each matching team member:

| Team member | Salesforce ID |
|---|---|
| Gina Bouthilette | 0055G000006QYfEQAW |
| Diane Frederick | 005f4000005rJxwAAE |
| Geoff Kendrick | 005Du000000lkHjIAk |
| Brandon Neil | 0055G0000082BeMQAU |
| Dawn Spikes | 005PH0000052InZYAU |
| David Young | 005f40000050NgkAAG |

Pratt Stubbs already has the correct ID, so leave his record unchanged. Do not add or change anything for Jeffrey Markel.

## Technical details

- Update only `public.users.salesforce_user_id`, matching both the confirmed user ID and full name so no similarly named person can be changed accidentally.
- Make no code, role, sign-in, or permission changes.
- Read the seven records back afterward and confirm every Salesforce ID exactly matches the supplied value.
