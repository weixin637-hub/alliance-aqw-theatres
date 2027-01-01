# Threat model

One page, reviewed at the start of each milestone. Last reviewed for text chat and GIFs on 1 January 2027.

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
| Teleporting, or walking into the snack bar or onto the crew terrace | The room checks distance, map edges and both crew areas on every step | Yes |
| A member sitting in a crew car, or two people in one seat | The room checks role, distance to the car or stool and that the seat is free. Losing the role puts someone back at the entrance | Yes |
| Flooding the room | 1 KB and 8 messages a second each, 10 connections an address, repeat offenders disconnected | Partly |
| Chat spam | 280 characters, 5 at once, then one every 2 seconds; staff can delete, clear and mute | Yes |
| Writing under someone else's name or badge | The room adds the name and role itself and ignores any sent along | Yes |
| Escaping a mute by leaving and coming back | Kept by account on the server until it ends | Yes |
| Member deleting, clearing or muting | Role and two-factor checked by the room; refusals logged | Yes |
| A “GIF” that is really a tracker or another site's picture | The room accepts only KLIPY's picture servers, and the page's security policy blocks the rest | Yes |
| Wearing something that doesn't exist, or changing character so fast it disturbs the room | The room checks every choice against one list, and allows one change every 1.5 seconds | Yes |
| Taking licensed character models from the public repository | Only locked copies are there; a test fails if an unlocked one appears | Yes |
| Scam links in chat | Shown as plain text, never clickable | By design |
| Code hidden in a Discord name or chat message | Cleaned on the server and shown only as text | Yes |
| Slipping past the waiting list into the movie | The relay asks the room whether the person has a place | Yes |
| Branch test links reaching real data | They have no database or secrets, so sign-in stays off | By design |

**Accepted for now:** a member can walk through a wall with a changed browser, except into the snack bar or onto the crew terrace. It gains them nothing. The snack bar check covers the room itself, not the counter.

**Also accepted:** visitors' browsers receive the unlocked characters, as any 3D site must, and the license allows that.

**Also accepted:** signed-in members' browsers can see the KLIPY key, because KLIPY requires browsers to search directly. Someone could use up its searches, which would only pause GIFs. A member with a changed browser could also send a KLIPY GIF that the strict filter hides; staff can delete it and mute them.

**Before launch (Milestone 3):** ZAP scan, CodeQL, Dependabot, secret scanning, `security.txt`, incident plan.
