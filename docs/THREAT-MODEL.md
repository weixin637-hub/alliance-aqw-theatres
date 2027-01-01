# Threat model

One page, reviewed at the start of each milestone. Last reviewed for Milestone 1 on 1 January 2027.

**What we protect:** members' Discord identity, the staff list, the big screen, and the free daily limits.

**Who might attack:** outsiders with the link, members playing pranks, someone using a stolen staff account.

| Way in | What stops it | Tested |
| --- | --- | --- |
| Picking an alliance they aren't in | The server compares the choice with Discord's own list | Yes |
| Forged or replayed Discord sign-in | One-time `state`, PKCE, short-lived cookie | Yes |
| Another website acting as a signed-in member | Strict cookie, own header, origin and fetch checks | Yes |
| Stolen session | Cookie hidden from scripts, stored scrambled, 60 minutes idle and 12 hours at most | Partly |
| Fake movie video or movie commands | The relay checks the role on every message and accepts one host | Yes |
| Member calling admin actions | Role and two-factor checked on the server every time | Yes |
| Teleporting or walking into the snack bar | The room checks distance, map edges and the staff room | Yes |
| Flooding the room | 1 KB and 8 messages a second each, 10 connections an address, repeat offenders disconnected | Partly |
| Code hidden in a Discord name | Cleaned on the server and shown only as text | Yes |
| Slipping past the waiting list into the movie | The relay asks the room whether the person has a place | Yes |
| Branch test links reaching real data | They have no database or secrets, so sign-in stays off | By design |

**Accepted for now:** a member can walk through a wall with a changed browser, except into the snack bar. It gains them nothing. The snack bar check covers the room itself, not the counter.

**Before launch (Milestone 3):** ZAP scan, CodeQL, Dependabot, secret scanning, `security.txt`, incident plan.
