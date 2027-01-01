# Setting up sign-in and the live room

Do these once, in this order. Nothing here asks for a payment card. If a page does, stop.

Your site: `https://alliance-aqw-theatres.alliancetheatres.workers.dev`

## 1. Let Cloudflare's builds create the database

Cloudflare's automatic build key can't make databases until you allow it. Without this step the next build fails, and the old site stays up.

1. In Cloudflare, click the person icon at the top right, then **My Profile → API Tokens**.
2. Next to **alliance-aqw-theatres build token**, open the **⋯** menu and choose **Edit**.
3. Add a permission: **Account**, **D1**, **Edit**.
4. Continue to the summary and save.

## 2. Publish Milestone 1

Merge the `milestone-1` branch into `main`. When the build is green, the site shows "Sign-in isn't set up on this copy of the site yet." That is expected.

## 3. Create the Discord application

1. Open <https://discord.com/developers/applications> and choose **New Application**. Name it `Alliance AQW Theatres`.
2. Open **OAuth2**. Under **Redirects**, add this address exactly, then save:
   `https://alliance-aqw-theatres.alliancetheatres.workers.dev/auth/callback`
3. On the same page, copy the **Client ID**.
4. Press **Reset Secret** and copy the **Client Secret**. Discord shows it only once. Treat it like a password: never put it in a file, a chat or GitHub.
5. Under **General Information**, set the **Privacy Policy URL** to
   `https://alliance-aqw-theatres.alliancetheatres.workers.dev/privacy`

No bot is needed.

## 4. Give Cloudflare the three secrets

In Cloudflare, open **Workers & Pages → alliance-aqw-theatres → Settings → Variables and secrets**. Under **Production**, add these. Set the type to **Secret** each time.

| Name | Value |
| --- | --- |
| `DISCORD_CLIENT_ID` | The Client ID |
| `DISCORD_CLIENT_SECRET` | The Client Secret |
| `OWNER_ID` | Your own Discord user ID |

To copy your user ID: in Discord, turn on **Settings → Advanced → Developer Mode**, then right-click your name and choose **Copy User ID**.

Turn on two-factor sign-in for your Discord account too. Owner, admin and staff tools stay off without it.

## 5. Open the alliances

1. Open the site and continue with Discord. As the owner you can pick any alliance.
2. Enter, press **Esc**, then **Menu → Alliances, staff and bans**.
3. For each alliance, paste its server ID, tick **Members can enter** and save. To copy a server ID, right-click the server in Discord and choose **Copy Server ID**.
4. Add staff and admins by their Discord user ID.

## 6. Add a contact before members sign in

The privacy notice needs a way to reach you, such as a new email address or a Discord support channel. Put it in `CONTACT` in `src/config.ts`.

## 7. Turn on GIFs

GIFs come from KLIPY. Without its key the chat works, but has no GIF button.

1. Open <https://partner.klipy.com> and create an account. If it asks for a payment card, stop.
2. Go to **API Keys** and create a platform for the site. Copy the key. Leave advertisements off.
3. In Cloudflare, open **Workers & Pages → alliance-aqw-theatres → Settings → Variables and secrets**. Under **Production**, add `KLIPY_KEY` with the key as its value and **Secret** as its type.
4. A new key allows 100 searches an hour for the whole site, which is enough for testing. Before a full movie night, use the Partner Panel to request **Production access**, which KLIPY describes as unlimited.

To try GIFs on your own computer first, make a file named `.env.local` in the project folder with this one line, then restart `npm run dev`. Git ignores this file.

```
KLIPY_KEY=your key here
```

## 8. Let Cloudflare unlock the characters

Some characters may be used on the site but not shared, so GitHub only gets locked copies. Cloudflare needs the key to open them. **Do this before you merge into `main`**, or the build stops and the old site stays up. Branch previews build without the key, using the shareable characters only.

1. Open `.env.local` in the project folder and copy the value after `AVATAR_KEY=`. Keep a copy in your password manager too.
2. In Cloudflare, open **Workers & Pages → alliance-aqw-theatres → Settings → Build**.
3. Under **Build variables and secrets**, add `AVATAR_KEY` with the value, mark it as a secret and press **Save**. If you can choose between Production and Preview, use **Production**. This is a different list from the one with the Discord secrets.

If you lose the key, run `node scripts/avatars/pack.mjs` after removing the `AVATAR_KEY` line. It makes a new key and locks everything again, as long as the `models` folder is still on your computer.

## Trying it on your own computer

`npm run dev` runs the whole site at <http://localhost:8787> with a pretend Discord, so you can sign in as an owner, admin, staff or member without real accounts.

| Command | What it checks |
| --- | --- |
| `npm test` | Shared rules, and random messages thrown at the message readers |
| `npm run test:site` | Every entry rule, while `npm run dev` runs in another window on a fresh database |
| `npm run test:load prepare`, then `run` | 58 pretend people walking and watching |

## The two-hour test on the real site

The same load test runs against the live site, using test accounts you add to the database yourself. It proves the free limits, which a test on one computer cannot. Viewers are all on the computer running the test, so it downloads about 110 megabits a second, or roughly 100 GB in two hours. Use a fast connection without a data cap.
