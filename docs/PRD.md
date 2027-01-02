# Discord drive-in world PRD

Dec 31, 2026 · @Astral Modulator

## Summary

Alliance AQW Theatres is a 3D desert drive-in cinema that runs in the browser, where members of allied Discord servers hang out as custom avatars and watch a movie together. It holds 50 members plus 8 whitelisted staff and works on phones and tablets. It uses only services that never ask for a payment card, so it can’t produce a bill.

Members sign in with Discord, choose their alliance (Raven, Solaris, Vanaheim, Stormforged, Oath or Alter), and get in once the site confirms they belong to it. Inside, they walk a colorful map, change their look, grab food and throw it, and park a car they have customized. Selected admins control the movie for everyone.

Three decisions shape the build:

1. **Movie source: the host shares their screen.** The host plays the movie on their own computer, and the site copies it to everyone’s big screen through its own relay on Cloudflare’s free plan. Hosts vary and may be in different countries, so the site checks each host’s upload speed and adjusts the quality. The relay is unproven at 58 people, so it is tested first.
2. **World style: real-time 3D.** People walk at eye level and turn towards or away from the screen, which flat art can’t do. The owner has agreed to an original desert drive-in that shares the mood of the reference pictures.
3. **Movie rights.** Only films the host has the right to show to a group should be played. Netflix, Disney+ and similar services usually block screen sharing and appear black.

## Free tools and their limits

Cloudflare’s free plan runs the website, the live room, the movie relay and the database, with no payment card. By calculation a full house of 58 fits inside it. The live room sleeps when nobody is inside and wakes when someone joins, so nothing has to be kept running.

| Job | Tool | Free limit |
| --- | --- | --- |
| Website files, 3D models | [Cloudflare Workers static assets](https://developers.cloudflare.com/workers/platform/pricing/) | Unlimited requests; 25 MiB a file |
| Sign-in, admin actions | [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits) | 100,000 requests a day |
| Live room (movement, food, seats) | [Cloudflare Durable Objects](https://developers.cloudflare.com/workers/platform/pricing/) | 100,000 requests and 13,000 GB-s a day |
| Movie relay (host’s shared screen) | Cloudflare Durable Objects, a separate one | Shares the limit above; [sending to viewers is free](https://developers.cloudflare.com/workers/platform/pricing/) |
| Profiles, alliance list, logs | [Cloudflare D1](https://developers.cloudflare.com/workers/platform/pricing/) | 5 GB, 100,000 rows written a day |
| Sign-in and server membership | [Discord OAuth2](https://docs.discord.com/developers/topics/oauth2) | No fee |
| 3D world in the browser | Three.js, TypeScript | Open source |
| Building 3D models and lighting | Blender | Open source |
| Starter models and textures | Kenney, Quaternius, Poly Haven | Public-domain licences |
| Code, checks, releases | GitHub | Free plan |
| Usage statistics (milestone 3) | Umami, hosted free plan | 100,000 events a month, 1 website, 6 months of data |

Cloudflare Realtime and R2 were ruled out because both ask for a card or PayPal account.

The licences for Three.js, Blender and the model libraries were not rechecked for this document; confirm them before launch.

### Does a full house fit?

| Resource | Worst case | Free limit | Result |
| --- | --- | --- | --- |
| Messages into the live room | 58 people walking nonstop at 4 messages a second = 232 a second | 2 million a day (20 messages count as 1 request) | 2.4 hours nonstop, or about 12 hours if people walk 20% of the time |
| Live room awake time | 24 hours at 128 MB = 11,059 GB-s | 13,000 GB-s a day | Fits all day |
| Movie relay awake time | 2-hour film = 922 GB-s | Same 13,000 GB-s | Fits beside the live room |
| Chat messages | 58 people writing 5 a minute each = 17,400 an hour, counted as 870 requests | 100,000 requests a day | Under 1% an hour |
| Movie pieces sent by the host | One every 2 seconds for 2 hours = 3,600 messages, counted as 180 requests | 100,000 requests a day | Under 1% |
| Movie data out to viewers | 57 viewers at 2 Mbps = 114 Mbps, about 103 GB a film | No published limit for this use | Must be proven in milestone 1 |

Daily limits reset at 00:00 UTC, which is 08:00 in Singapore, so an evening movie night in Asia never crosses a reset. For US evenings, a reset during the show only refreshes the limits. Past a daily limit the service [returns errors](https://developers.cloudflare.com/durable-objects/platform/pricing) rather than a bill.

**Terms to watch:** Cloudflare’s [Developer Platform terms](https://www.cloudflare.com/zh-cn/service-specific-terms-developer-platform) don’t ban video, but let it temporarily limit an account whose load burdens its network. The worst outcome is a stopped movie, not a charge.

### Why not Render

Render is the backup choice. Its [free server](https://render.com/docs/free) sleeps after 15 minutes without traffic and takes about a minute to wake, and its free database expires after 30 days.

## Goals

The launch succeeds if a full house can watch one movie together, on any device, at zero cost.

| Goal | How we measure it |
| --- | --- |
| Only allied members get in | 0 entries by accounts outside the alliance list in testing |
| Capacity holds | 50 members + 8 staff connected for 2 hours without a dropped room |
| Everyone sees the same scene | Viewers within 2 seconds of each other, and at most 8 seconds behind the host |
| Runs on phones | At least 30 frames a second on a mid-range phone with 58 avatars in the room |
| Fast to enter | From Discord approval to walking around in under 20 seconds on 4G, with finer detail loading after |
| Free | $0 spent, and no payment card on any account |

**Not in the first release:** voice chat, more than one room, hosting from a phone, recording or storing movies, a phone app, and anything paid. Discord already covers voice.

## Roles and permissions

Movie control is its own switch, so an admin can manage servers without being able to touch the movie. The server checks the role on every action; hiding a button is never the only protection.

| Action | Member | Staff | Admin | Admin + movie control | Owner |
| --- | --- | --- | --- | --- | --- |
| Walk, sit, customize, throw food | Yes | Yes | Yes | Yes | Yes |
| Go inside the gas station shop | Yes | Yes | Yes | Yes | Yes |
| Go inside the snack bar | – | Yes | Yes | Yes | Yes |
| Go up to the crew terrace and sit in its cars | – | Yes | Yes | Yes | Yes |
| Choose own movie quality | Yes | Yes | Yes | Yes | Yes |
| Use the 8 staff places | – | Yes | Yes | Yes | Yes |
| Write in chat, delete own messages | Yes | Yes | Yes | Yes | Yes |
| Delete any chat message, clear the chat, mute a person below their own role | – | Yes | Yes | Yes | Yes |
| Remove a person, pause food throwing | – | Yes | Yes | Yes | Yes |
| Edit alliance servers and bans; add or remove staff | – | – | Yes | Yes | Yes |
| Share a screen as host, stop the share; set room volume and top quality | – | – | – | Yes | Yes |
| Add or remove admins, grant movie control | – | – | – | – | Yes |
| Turn usage statistics on or off | – | – | – | – | Yes |

- The owner is Discord ID `<OWNER_DISCORD_ID>`, set on the server at launch, so there is no default admin login.
- Staff, admins and the owner must have two-factor sign-in turned on in Discord. The site reads this from the `mfa_enabled` field and hides and refuses their tools if it is off.
- Whitelisting uses the Discord user ID, never the name, because names can be copied.

## Getting in

People enter with Discord only, and the server decides who fits before anything loads.

![Diagram: Staff can still enter when all 50 member places are full (how someone gets in · 4 checks)](images/chart-26a112d32ddf34de.png)

+ Sign in with Discord · approve profile and server list
+ Site asks: which alliance? · they pick one of the six
+ Really a member, not banned? · checked with Discord, every sign-in
+ Not allowed in · can pick again or see how to join
+ On the staff whitelist? · matched by Discord ID
+ One of the 8 staff places free? (highlighted) · members can never use these
+ Member place free? · 50 places
+ Waiting list · let in when a place opens
+ Enter the drive-in
+ Sign in with Discord → Site asks: which alliance?
+ Site asks: which alliance? → Really a member, not banned?
+ Really a member, not banned? → On the staff whitelist?: Yes
+ Really a member, not banned? → Not allowed in: No
+ On the staff whitelist? → One of the 8 staff places free?: Yes
+ On the staff whitelist? → Member place free?: No
+ One of the 8 staff places free? → Member place free?: No
+ Member place free? → Enter the drive-in: Yes
+ Member place free? → Waiting list: No
+ Waiting list → Enter the drive-in
+ One of the 8 staff places free? → Enter the drive-in: Yes

### Sign-in

- The site asks Discord for two permissions: `identify` (name, ID, picture) and `guilds` ([the list of servers they are in](https://docs.discord.com/developers/resources/user)). It never asks for email, messages or the ability to post.
- Right after sign-in, the site asks “Which alliance are you from?” and shows six choices: Raven, Solaris, Vanaheim, Stormforged, Oath and Alter. How someone reached the link doesn’t matter.
- The server then checks Discord’s list to confirm they really are in the alliance they chose. Without this check, anyone with the link could pick a name and walk in. If it doesn’t match, they can pick again. The rest of the list is discarded without being saved.
- The chosen alliance shows above their head. Someone in several alliances can switch by signing in again.
- Discord’s access token is used once and then revoked. It never reaches the browser.
- Only the matching alliances are remembered for the sign-in, so someone who picks the wrong one can pick again without returning to Discord.
- Membership is rechecked at every sign-in, and a sign-in lasts at most 12 hours. Someone who leaves an allied server mid-session is caught at the next sign-in, or staff can remove them at once.

* The sign-in page says “A fan-made site, not affiliated with or endorsed by Discord or Artix Entertainment”, because it uses Discord sign-in and has AQW (AdventureQuest Worlds) in its name.

### 50 members + 8 staff

- Staff, admins and the owner all count toward the 8 staff places, and take one of those first. They use a member place only when all 8 are taken and a member place is open.
- This keeps 50 places for members even when 8 staff are already inside. The hard limit is 58.
- One Discord account holds one place. Opening a second tab moves the session there.
- A dropped connection holds its place for 60 seconds, so a phone that loses signal can come back.
- When full, members see their position on a waiting list and enter automatically.

### Admin panel

- **Alliance servers:** add by server ID or by picking from the admin’s own servers; switch on or off; set the short clan name shown above avatars. The six alliances are listed from the start, but one can be chosen only after its server ID is added and it is switched on. The owner can always enter, so they can add the IDs. Switching one off removes the people who chose it within 60 seconds.
- **Staff and admin list:** a page where the owner can add or remove people at any time, with no code change. Each entry has a Discord user ID, a role (Staff or Admin), a movie-control switch for admins, and an optional note such as a name. Changes apply within 60 seconds.
- The list starts empty except for the owner, who has every permission, including movie control. Admins can add and remove staff, but only the owner can add admins or grant movie control.
- The list can hold more than 8 people, but only 8 staff places exist.
- **Bans and history:** ban by Discord ID with a reason, and see who changed what and when.
- **Usage statistics switch:** the owner can turn Umami on or off for the whole site. See “Usage statistics”.

## The drive-in world

The world is one 3D desert scene at dusk that everyone shares, with seven places to visit and the movie screen visible from the parking lot.

| Place | What people do there |
| --- | --- |
| Entrance gate | Arrive and see a short controls guide |
| Parking lot and screen | Watch standing, or sitting in, on or up on any parked car |
| Dressing room | Inside the gas station, through the right-hand door. Talk to Sunny to change your character |
| Snack bar | A long brick building under a black steel canopy with a wooden ceiling and strips of light. Its deck has three tables, a low lit stone wall and flower beds; a tall neon guitar marks it from afar. Order popcorn, candy, junk food, or fruit and vegetables at the paneled wooden counter. Staff, admins and the owner can also go inside through the staff door, and on through a doorway beside the drinks fridge into the kitchen: a steel range and griddle under a hood, work tables, sinks, a cold store and a rack of supplies. Four cooks are always at work there. Everyone else sees it through the opening behind the counter |
| Ice cream van | Near the snack bar, on the side of the gate. A glossy pink van, a little dusty from the road, with slim headlights, a honeycomb grille and its name on the hood. It has a giant cone on its roof, our own mascots on its side, and an opening where Mr. Scoops serves. Open to everyone |
| Gas station | Beside the snack bar. Art Deco building with ten pumps in front, on five islands, under a wide canopy with a glowing amber ceiling. It stands on two round white columns and a slim lit one. Each pump has a dial, three grades of fuel to choose from and a hose; posts between them offer air and water. The left door leads to the shop and the right one to the dressing room; an arch joins them. Open to everyone |
| Crew terrace | Across the lot from the gas station. A rocky hill whose sandy sides slope up gradually between worn ledges, with eight luxury open-top cars on its flat top facing the movie. A gentle path leads up, through a neon gate and a velvet rope that sinks for staff, admins and the owner |
| Garage | Choose and customize a car |

### Look and feel

The owner’s reference pictures set the mood: a purple dusk sky, red cliffs, palms and cacti, light rain, a huge glowing screen and rows of colorful retro cars. The result should feel close to them, but it will show less fine detail than a full PC game.

- **Smooth on weak graphics chips.** Many laptops have a weak and a strong chip, and browsers may pick the weak one. The site learns how fast the chip is and hands it frames at an even pace, draws the glow in few small steps, and lowers sharpness when frames come too slowly. “Test speed” in the menu tours the map and names the chip in use. Target: at least 30 frames a second in the slowest moments.
- **Short walks.** The gas station and the snack bar stand right beside the parked cars. From an average car, either one is about 6 seconds away walking and 3 to 4 running.
- **Original design.** The layout, buildings, signs, screen frame, cars and characters are our own. Nothing is copied or extracted from the game in the pictures, whose [fan-work guidelines](https://wutheringwaves.kurogames.com/p/en/produce.html) leave out games and software.
- **Lighting is baked.** Shadows and glow are worked out in advance and saved into the scene, which keeps phones fast. The movie screen’s light on the ground is the one effect that changes live.
- **Simplified on purpose:** wet-ground reflections, grass and rock detail.
- **Two detail levels.** The full version downloads up to 30 MB and the light version up to 12 MB. Weaker phones get the light one automatically, and anyone can switch.
- **Camera:** behind the avatar’s shoulder. On a computer, the view and the avatar turn as the mouse moves, with no button held; on a phone, drag to look around. Pinch or scroll to zoom.

### Avatars and name tags

- **Editor options for the first release:** 6 skin tones, 8 facial expressions, 10 hairstyles, a free hair-color picker, 12 outfits with color choices, and 12 accessories such as glasses, hats and headphones.
- **Characters** are ready-made models by Quaternius, chosen because the first block-shaped avatars looked clunky: humans, elves and orcs, who share outfits, plus 7 monsters in 3 colors and 4 mechs in 5 colors, who don't wear outfits. Until someone visits the dressing room, they get one automatically and keep it.
- **What the packs allow today:** 2 outfit styles for each build in 3 colors, 6 hairstyles in any color, and no expressions. The options above need more packs or our own pieces.
- **Files that may not be shared** (elves, orcs, monsters) are locked before they enter the public repository, and unlocked during the build. See `avatars/README.md`.
- **Speed:** each kind of character is a separate small file (0.2 to 1.7 MB) that loads only when someone in the room uses it. Every character has three detail levels, and weaker devices use the lighter ones with smaller pictures.
- Expressions can also be changed anywhere from a quick menu, without visiting the dressing room.
- **Name tag above each head:** Discord profile picture, then display name, then clan server name underneath. Staff and admins get a small badge.
- In a crowd, the nearest 20 people show full tags and the rest show only a picture. Tapping anyone shows their full tag.
- The **crew terrace** has eight cars in three models of our own design, with no real badges or copied shapes: the Vesper (a low wedge supercar), the Comet (a flowing grand tourer) and the Regent (a stately long-nosed cabriolet). Each has two seats.
- The crew’s cars work like every other car (see Cars), but only the crew can use them. Every kind of character can sit; mechs fold up, and large ones shrink a little to fit under a roof.
- **Sunny** runs the dressing room, sitting on the ledge of a giant old television with a slowly turning ring of stars and horseshoes. A tall, curved metal speaker stands on each side, and a walnut hi-fi console under the ledge has glowing meters, a radio and turning tape reels. They are decoration and make no sound. Sunny is our own character: a model from the free packs with a hat, bandana, star and belt made for this site, and pink hair.
- Coming close shows “Talk to Sunny” (E on a computer), and Sunny waves hello once. The camera turns to a small round stage of inlaid wood in a polished metal ring, where each choice appears at once. The tall mirror behind it has a pink and violet frame, a coyote of our own printed in the corner, and it is a real one: within 10 meters it shows everything in front of it, visitors included, even to someone who looks through their own eyes. The room is drawn a second time for that, but only while somebody looks at the mirror from close by, and slow graphics chips draw it smaller, less often and without what is far outside; from farther away it shows a soft picture taken when the site loads. On the wall opposite hangs an advertisement for High Noon denim with Callum, a member of the alliance, his fish, and jeans up to his armpits. Nobody else sees it until the person presses “Wear this”; then everyone does, within a second.
- **Mr. Scoops** runs the ice cream van. He is the free male model with round spectacles, a paper hat, a moustache, a bow tie and an apron made for this site. He waves and says hello to whoever comes close, and “Talk to Mr. Scoops” gets another line from him. He hands out nothing until the food milestone. His ice creams have spoon folds, chips, sauce and sprinkles, and a tall sundae stands on the roof.
- **The cooks** in the snack bar’s kitchen are as different as the characters people can choose: an elf stirs the soup, an imp flips a burger that really turns over in the air, a puglin washes up on two cases of cola, and a mech rolls out dough on a floured board. No Quaternius pack has cooking moves, so these were made for this site, along with the hats, aprons and tools. They load and work only while someone is near. Where the licensed models are missing, such as in a copy of the public repository, a human takes the elf’s place and the two monsters stay away.
- The server accepts only characters that exist, and at most one change every 1.5 seconds. The list of what exists is in `shared/looks.ts`.
- Looks are saved to the account and return on the next visit.
- Giants are shrunk to about 2 meters so nobody blocks the movie.

### Text chat

Everyone inside shares one chat box, in the lower right corner. On a computer, Enter starts a message, Enter again sends it, and the mouse goes back to looking around. On a phone, a “Chat” button opens the box.

- **Nothing is saved.** The live room passes each message on and forgets it. Newcomers see only what is written after they arrive.
- **Emoji:** typed from any keyboard or picked from a list of about 130. They use the device’s own emoji pictures, so nothing extra loads.
- **Chat bubble:** each message also appears above its sender’s avatar for 5 seconds. A newer message replaces it, long ones are cut after four lines, and deleting the message removes the bubble too.
- **Hidden box:** new messages float over the view for 9 seconds and the button counts unread ones. The browser remembers whether the box was open.
- **Limits:** 280 characters a message, 5 messages in a quick burst, then one every 2 seconds. Links show as plain text and can’t be clicked.
- **Staff controls:** “⋯” beside a message deletes it or mutes its writer for 10 minutes, 1 hour or 12 hours. “Clear” empties the chat for everyone. The menu’s people list can also mute. Muting follows the account, so leaving and coming back doesn’t lift it.
- Staff can mute only people below their own role, and need two-factor sign-in, as for every staff tool. Each action goes in the history with the person’s name, never the message.
- **Look:** the chat box, its button and its floating messages use a see-through neon pink to neon yellow gradient over a dark layer, with light text, so they don’t outshine the movie.

**GIFs** come from [KLIPY](https://docs.klipy.com/), chosen because Google closed Tenor’s service in 2026 and GIPHY charges for a full key.

- The “GIF” button opens popular GIFs and a search. Pressing one sends it. It also shows in the bubble above the sender.
- **Free limits:** KLIPY’s test key allows 100 searches an hour for the whole site. An unlimited key is requested with a form in its Partner Panel. If KLIPY ever asks for payment, remove the key: the button disappears and chat carries on.
- **KLIPY’s rules:** searches and pictures go straight from each browser to KLIPY, never through our server or a copy of ours. The search box must say “Search KLIPY”, and results stay in KLIPY’s order.
- So GIF searches use none of the Cloudflare limits, and a sent GIF costs the same as a text message, because only its address passes through the room.
- **Safety:** every search uses KLIPY’s strictest filter. The room accepts only addresses on KLIPY’s picture servers. Staff can delete a GIF and mute its sender like any message.
- **Speed limit:** a GIF counts as two messages. **Phones:** only the three newest GIFs move; older ones rest until pressed. Reduced-motion settings keep all of them still.
- Anyone can hide GIFs in the menu. Their browser then loads one only when they press “Show GIF”.
- The site works without a KLIPY key; there is just no GIF button.

### Food

- A person carries one food type at a time, with unlimited refills at the snack bar.
- Aim and throw at people, the ground, cars or the screen. Each food lands differently: popcorn scatters, a tomato splats, candy bounces.
- Splats fade after 8 seconds. Being hit plays a short funny reaction and never moves or blocks the person.
- Limit: 2 throws a second each. Anyone can hide food effects for themselves, and staff can pause throwing for everyone.
- Food splats on the movie screen too, covering part of the picture until it fades.

### Cars

- The lot has 30 bays: 19 hold cars, 6 hold a table with stools, and 5 are empty. Cars and stools have far more than 58 places between them, so everyone can sit.
- **Some cars stand sideways**, pointing left or right, so people can sit along the hood, the edge of the roof or the trunk with their body towards the movie. Whichever way a seat points, the first look is at the screen.
- **Barrel tables** stand between the cars: a blue barrel under an inlaid sunburst top, with drinks and three stools each. The snack bar’s three tables, and the nine stools along its counter, are dark wood and brass with oxblood leather seats, to match the bar. The canopy rises towards the movie, so it hides no more than a sliver of it from any seat. Anyone can sit on any stool (E, or “Take a seat”).
- **The projector** stands behind the back row: a reel-to-reel film projector about nine meters tall, in turquoise enamel and brass on a wooden tripod that people can walk under. Its reels turn, film runs through its rollers, and its beam ends at the screen. Film cans lie by its back leg.
- **A sky that shifts.** The dusk mixes its colors differently over time: dusk, golden, rose and violet, about three minutes each, fading slowly from one to the next. Yellow over the sunset, pink above it and purple overhead set the mood of the place, so all three stay in every one of them, and none is darker than dusk. Clouds drift, stars twinkle and wheel, the moon sways slowly over the sky beside the screen and never sets, and a star falls every minute, on the minute. The evening light follows a little. It runs by the clock, so everyone in the room sees the same sky. The moon is a cratered crescent, and somebody small with angel wings sits on it, fishing for stars: the wings open and close, the rod dips, and the line hangs all the way down to the desert, with a star that is let down and drawn up again. Twinkling, falling stars and the fisher’s movements are off for anyone whose device asks for less motion.
- **Rain** is light. Within about 10 meters of a person, each drop that lands leaves a tiny ripple ring and a few hopping droplets, on the sand and on cars, tables and roofs. Nothing splashes indoors or under the canopies. Rain and splashes are off for anyone whose device asks for less motion.
- **Goods on display** fill all three rooms, each with its own printed label. The gas station shop has glass-door coolers, snack shelves with price tags, a hot food counter, magazines and crates of fruit and vegetables. The outfitters have a full clothes rail, hats, boots, bags and two dressed shop dummies. The snack bar has a popcorn machine, a soda fountain, hot food, sweets and produce. Every brand is made up for this site, and there is no alcohol, tobacco or weapons. The goods are decoration until the food milestone, and are not drawn from far away.
- **Anyone can use any car in the lot.** Standing beside one shows a button for each free kind of place: inside, on the hood, and on the roof, or up on the back of an open car. A pickup also has a straw bale in its bed. On a computer E takes the first and the number keys take the others. E, a walking key or the joystick gets off. One person a place.
- **Nothing blocks the movie from inside.** Windows and roofs are see-through from the seats, though the car looks complete from outside, and people on your own car’s hood or roof are hidden from you.
- **Interiors** are detailed up close: a digital cockpit with a street map and light lines (Vesper), round dials and vents (Comet), quilted cream leather with wood and twin screens (Regent), and chrome 1950s dashboards with a glowing radio in the lot’s cars. None carry real brands.
- Six designs of our own: a finned convertible, a two-tone coupe and a pickup in the lot; the Vesper, Comet and Regent on the crew’s hill. Cars close to you are drawn in full detail and far ones more simply.
- Claiming an empty bay parks that person’s own car there. A friend can take the second seat.
- Options: 6 car types (classic convertible, pickup, van, mini, sports, retro sedan), a free color picker, and 6 themes (plain, flames, galaxy, floral, neon, racing).
- People can sit or stand at any time. Standing lets them walk around while the movie keeps playing.
- A bay is freed when its owner leaves the site.

### Movie screen

An admin with movie control presses “Share screen”, picks the browser tab playing the movie, and it appears on the big screen for everyone. When the host pauses, plays or skips in their own player, everyone’s screen follows a few seconds later.

| Control | Who | How |
| --- | --- | --- |
| Play, pause, skip | Host | In the host’s own movie player |
| Start or stop the share | Admins with movie control | Button on the site; only one host at a time |
| Room volume | Admins with movie control | Slider that applies to everyone |
| Top quality | Admins with movie control | High (720p, 2 Mbps) or Low (480p, 0.8 Mbps) |
| Own quality | Every viewer | Auto, High or Low; the only movie control members see |

- **How it works:** the host’s browser records the shared tab in 2-second pieces and sends each one once. Each piece stands on its own, so late arrivals can start at any piece. The relay passes it to every viewer, and everyone watches about 3.5 seconds behind the newest piece. Nothing is saved.
- **Hosting needs** a computer with Chrome or Edge. The upload speed needed is checked before each show (see “Hosts in different places”). [Firefox and Safari can’t share sound](https://caniuse.com/mdn-api_mediadevices_getdisplaymedia_audio_capture_support), and [phones can’t share a screen](https://web-platform-dx.github.io/web-features-explorer/features/screen-capture/). Phones can still watch.
- The site asks the host to share one tab rather than the whole screen, so private notifications stay hidden and the sound comes through.
- A movie file on the host’s computer works too: open it in a browser tab and share that tab.
- Late arrivals join at the current moment. If the host drops out, the screen shows “Back soon” and waits 60 seconds.
- Browsers block sound until a person taps, so everyone taps “Start watching” once on entry.
- iPhones may ignore volume set by a website, so people there use their volume buttons. Test this in milestone 1.

**If the relay test fails:** the host streams to YouTube Live, which needs no card, and viewers watch it in a flat panel over the world. On that backup, splats, the hidden volume control and admin-set quality are lost, because [YouTube’s player must stay uncovered](https://developers.google.com/youtube/terms/required-minimum-functionality) and [ignores quality commands](https://developers.google.com/youtube/iframe_api_revision_history).

### Hosts in different places

Any admin with movie control can host, from any country, so the site measures each host’s connection instead of assuming a speed. The check takes about 10 seconds and runs before every share.

| Host’s steady upload | What the site does |
| --- | --- |
| 4 Mbps or more | Sends High and Low, so viewers can choose |
| 1.5 to 4 Mbps | Sends Low (480p) only, and tells the host why |
| Under 1.5 Mbps | Advises against hosting and suggests another admin takes over |

- If the connection weakens during the movie, the site drops High first and keeps Low running.
- Another admin can take over without anyone leaving the room.
- Viewers hold a few seconds of video in reserve, which hides most differences in distance.
- Most members are in Asia and some are in the US, so the live room runs in Asia-Pacific. US members may see others move a fraction of a second late. If their movie stutters in testing, a second relay is added in the US.
- The milestone 1 test includes a host and viewers in Asia and in the US.

### Fullscreen option

Looking at the movie screen brings up a small “Fullscreen” button. If it isn’t used within 3 minutes, it hides, and it returns only after the person looks away and looks back.

- **Looking at the screen** means at least half of the screen is in the person’s camera view, whether standing or seated.
- **Looking away** means the camera turns away or the person walks off, so the screen is out of view for at least 2 seconds. This stops small movements from resetting the button.
- Looking back shows the button again with a fresh 3 minutes. The time is one setting, so it can be changed after testing.
- The button is small and slightly see-through, but its touch area is still 44 × 44 pixels. It fades in and out and never pauses the movie.
- It sits just under the lower corner of the movie screen, so it never covers the picture. On a computer the F key does the same.
- Pressing it glides the view slowly towards the screen until the picture fills the display, and leaving glides back to the same spot or seat. People who prefer less motion get a plain fade.
- Fullscreen shows the movie, at the same shared moment, with the chat beside it and the viewer’s quality choice. Name tags, food and the map are hidden.
- The chat is the same box with the same look and messages, grown to the full height on the right. The movie makes room for it, so nothing is covered. “Hide” gives the movie the whole display; new messages then float over it for a few seconds, and the site remembers the choice. On a phone held upright the chat sits under the movie, and on one held sideways it starts hidden.
- Esc while writing only stops the writing; the movie stays.
- The avatar stays where it is, and others can still see it and throw food at it.
- Esc, the phone’s back gesture or an “Exit” button returns to the map. The Fullscreen button then shows again with a fresh 3 minutes.
- Some phones, iPhones in particular, may not allow true fullscreen for a web page. There the movie fills the browser window instead. Test this in milestone 3.

### Phones and tablets

- Move with a thumb joystick, pushed to its edge to run, or by tapping a spot, and drag elsewhere to look around. Large buttons for sit, throw and expressions sit under the other thumb. On a computer: WASD or arrow keys to walk, Shift to run, and moving the mouse turns the view without holding a button. Browsers need one click first, so “Enter the drive-in” gives the mouse to the view. Holding Alt brings the cursor out until it is let go, and Esc brings it back for good.
- Works in portrait and landscape. A “Watch” view enlarges the movie but keeps a strip of the world visible, unlike fullscreen, which hides the world.
- Buttons are at least 44 × 44 pixels and avoid the notch and home bar.
- Weaker phones automatically get the light version, with fewer decorations and shorter effects.
- Reduced-motion settings are respected, and no information relies on color alone.

## How it is built

One live room on Cloudflare holds the truth about who is inside and where they are, and a separate relay carries the movie so that heavy video never slows down movement. Browsers send requests, and the server checks each one before telling everyone else.

![Diagram: The browser only asks; the server decides (how the parts connect)](images/chart-9b3bb9266823bc81.png)

+ Cloudflare
  + Live room · counts 50 + 8, moves people, · seats, food hits
  + Web server · sign-in, alliance check, · saved looks, admin panel
  + Database · profiles, alliance list, whitelist, bans, admin history
  + Movie relay · copies the host's screen · to every viewer
+ Browser on a phone, tablet or computer · draws the 3D world and movie; holds no Discord token
+ Discord · who they are, their servers
+ Browser on a phone, tablet or computer ↔ Live room: WebSocket: moves, throws
+ Browser on a phone, tablet or computer ↔ Web server: HTTPS: pages, settings
+ Browser on a phone, tablet or computer ↔ Movie relay: shared movie
+ Live room ↔ Web server
+ Live room ↔ Database
+ Web server ↔ Database
+ Web server ↔ Discord

- **Movement:** a browser sends at most 4 position updates a second, and only while walking. The room sends everyone a combined update 10 times a second, and other avatars are smoothed between updates.
- **Saving free quota:** seated people send almost nothing. If 70% of the day’s messages are used, the update rate halves automatically.
- **Reconnecting:** if the room restarts, browsers reconnect on their own within 5 seconds, back at the same place and movie moment.

* **Movie relay:** it accepts video only from the current host and keeps just the last few seconds in memory. If one relay can’t serve 57 viewers, they are split across several.

### What is stored

| Data | Why | Kept for |
| --- | --- | --- |
| Discord ID, display name, picture reference | Name tag and permissions | Until deleted, or 90 days after the last visit |
| Chosen alliance | Entry check and name tag | Same |
| Avatar and car choices | Return to the same look | Same |
| Sign-in session (scrambled, not readable) | Stay signed in | 12 hours |
| Alliance list, staff whitelist, roles | Admin settings | Until an admin changes them |
| Whether Discord two-factor is on | Unlocks staff and admin tools | With the sign-in session |
| Title, host and time of each movie | Shows who shared what | 90 days |
| Bans | Keep banned accounts out | Until lifted |
| Admin and staff history | Accountability | 90 days |
| Chat mutes (Discord ID and end time) | Keep a muted person from writing | Until the mute ends, 12 hours at most |
| Security logs with network addresses | Limit abuse and investigate problems | Up to 3 days |

Email, Discord messages, chat messages, non-allied servers, Discord tokens and shared movies are never stored. Each person gets a “Delete my data” button, and the site has a privacy notice (see “Privacy notice”). A ban stays after deletion, as a scrambled code of the Discord ID plus the reason, because Discord’s terms require its data to be deleted on request.

### Usage statistics

[Umami](https://docs.umami.is/) shows how the site is used without cookies or personal data. It runs on its own servers, and browsers send events straight to it, so it uses none of the Cloudflare limits.

| Question | What is measured |
| --- | --- |
| When is the site busiest? | Visits by day and hour |
| Where and on what do people join? | Country, device and browser |
| Where do people give up? | Steps: opened site, signed in, chose alliance, got in, started watching |
| Which features are popular? | Food thrown, car types, outfits, fullscreen, quality chosen |
| Which alliance is most active? | Alliance name only, never who |

- **Never sent:** Discord names, IDs, pictures or movie titles. Umami is not loaded in the admin panel.
- **Off switch:** when off, the site stops loading Umami and sends it nothing, and open pages refresh within 60 seconds. Everything else keeps working and past statistics stay in Umami. It starts switched off, and the owner turns it on for the milestone 3 pilot.
- **When to use it:** a security problem at Umami, a bug that may come from its script, or statistics nearing the monthly limit.
- **Staying inside the free plan:** at an estimated 40 events a person, 100,000 events cover about 43 full-house movie nights a month. Repeated actions such as throwing food are counted once per visit, as a total.
- **If Umami is down or blocked,** the site carries on normally. Ad blockers will make the numbers a little low.
- The privacy notice lists Umami and what it receives.

The free plan’s limits and card-free sign-up come from [third-party listings](https://tailkits.com/tools/umami/); confirm them when creating the account.

## Privacy notice

The website must have a privacy notice that tells people, in plain words, what it collects and which outside services it uses. This is also a condition of using Discord sign-in: Discord’s [developer terms](https://support-dev.discord.com/hc/articles/8562894815383) require an accurate privacy policy that is easy to reach from the site and linked in Discord’s Developer Portal.

### Where it appears

| Place | What people see |
| --- | --- |
| Front page, before sign-in | A three-line summary and a link to the full notice, right above “Continue with Discord” |
| Its own page, `/privacy` | The full notice, open to anyone without signing in |
| Bottom of every page | A “Privacy” link |
| Settings menu inside the 3D world | A “Privacy” link beside the “Delete my data” button |
| Discord Developer Portal | The address of the `/privacy` page |

The summary reads: “We use your Discord name, picture and server list to let you in and show your name tag. We don’t see your email or your Discord messages. We never sell your data.”

### Draft of the full notice

**Who runs this site.** Alliance AQW Theatres is a fan-made site, not affiliated with or endorsed by Discord or Artix Entertainment. Contact: (to be added).

**What we collect and why**

- Your Discord ID, display name and picture, to sign you in and show your name tag.
- The list of servers you are in, checked once at sign-in to confirm your alliance. We keep only the alliance you chose and discard the rest.
- Your avatar and car choices, so you look the same next time.
- Your network address, to limit abuse and keep the site secure.
- Staff and admin actions, and bans with their reason.
- If staff mute you in chat, your Discord ID until the mute ends, which is 12 hours at most.

**What we don’t collect.** We don’t receive your email address, Discord password or Discord messages. We don’t save chat messages, and we don’t record movies or shared screens.

**Who can see you.** Everyone in the theatre can see your name, picture, alliance, avatar, car, what you do there and what you write in chat. They could copy or screenshot it. If you host, everyone sees the screen or tab you share.

**Services we use**

| Service | What it does | What it receives |
| --- | --- | --- |
| Discord | Sign-in, checking your alliance, and profile pictures | That you signed in to this site, and your network address when pictures load |
| Cloudflare | Runs the website, live room, movie relay and database | Everything listed above, and your network address |
| KLIPY | GIFs in chat | What you search for, and your network address and browser type when a GIF loads; never your Discord name or ID |
| Umami | Counts how the site is used, without cookies | Pages and features used, country, device, browser and alliance name; never your Discord name or ID. Your network address reaches it, as with any website, but Umami says it collects no personal data |
| YouTube (only if the backup movie player is in use) | Plays the movie | Your network address and what you watch, under YouTube’s own policy |

**Cookies and storage.** We use one cookie, to keep you signed in for up to 12 hours. Your browser may also remember display settings. There are no advertising cookies.

**How long we keep it.** Your profile is kept until you delete it, or for 90 days after your last visit. Security logs are kept for up to 3 days, and staff and admin history for 90 days. Bans are kept until lifted.

**Your choices.** You can delete your data at any time from the settings menu, or ask us to correct it. You can also remove this site under Authorized Apps in Discord. If you are banned, we keep a scrambled code in place of your Discord ID so that the ban still works.

**Sharing.** We never sell your data or give it to advertisers. The services above may process it outside your country.

**Changes.** If we change what we collect or which services we use, we update this page and show you the summary again at your next sign-in. Last updated: (date).

### Rules for keeping it true

- No new outside service goes live until it is in the notice.
- The services table matches what is switched on. If Umami is off, the notice says so.
- The notice carries a version number and date, and people see the summary again after an important change.
- If data is exposed, the incident plan includes telling Discord promptly and telling affected members.
- The notice is a plain-language draft, not legal advice. Singapore’s data protection law expects organisations to [tell people the purpose](https://www.pdpc.gov.sg/Overview-of-PDPA/The-Legislation/Personal-Data-Protection-Act/Data-Protection-Obligations) before collecting their data. Members in the US and elsewhere may be covered by other rules.

## Security

The biggest risks here are strangers getting in, members faking admin actions, and someone flooding the room until the free limits run out. All 70 baseline safeguards were reviewed: 48 are required, 3 deferred and 19 don’t apply. The full list is in Security checklist.

| Threat | Protection |
| --- | --- |
| Outsider picks an alliance they don’t belong to | Server checks Discord’s own list at every sign-in and refuses if Discord can’t answer |
| Member sends fake admin or movie commands | Role checked on the server for every message; refusals are logged |
| Stolen session | Token never reaches the browser; protected cookie; 12-hour limit; admins can sign anyone out |
| Stolen admin account | Two-factor required on Discord; only the owner can appoint admins |
| Bot or prankster floods the room | Size, rate and connection limits; repeat offenders are disconnected |
| Cheating (speed, walking through walls) | Room checks speed and map edges and moves the person back |
| Spam or abuse in chat | Length and speed limits; links can’t be clicked; staff can delete, clear, mute and remove |
| Harmful text in a chat message | Cleaned on the server and shown only as plain text, like names |
| Harmful text in a Discord name | Shown as plain text, cut to 32 characters, hidden characters removed |
| Someone hijacks the big screen | Only admins with movie control can send video; one host at a time; any such admin can stop the share at once |
| Poisoned code package | 7-day waiting period, install scripts off, locked versions, automatic scans |
| Umami’s script is tampered with | Owner’s off switch; kept out of the admin panel; sign-in cookie can’t be read by scripts |

### Protecting the live room

These follow [OWASP’s WebSocket guidance](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet):

- Connections are accepted only from this site’s exact address, with a valid session, over an encrypted link.
- Each live-room message is at most 1 KB, and each person sends at most 8 a second. Only the host may send movie pieces, of at most 2 MB each. That is above OWASP’s suggested starting point of about 100 a minute, because walking needs it.
- One live-room and one movie connection per Discord account, and a cap per network address that still lets a household join.
- Sessions are rechecked every 30 minutes. Signing out, a ban or a removal closes the connection at once.
- Connections with no heartbeat for 60 seconds are closed.

Sign-in follows [RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html), the August 2026 best practice for browser apps: the server keeps the Discord token and the browser gets only a cookie.

## Build order

The riskiest parts, 58 people and a shared movie on a free plan, are proven first. Each milestone ends with a test that must pass before the next begins.

| # | Milestone | Includes | Done when |
| --- | --- | --- | --- |
| 0 | Look test | Small 3D scene: dusk sky, cliffs, screen, three cars | The owner likes the look, and it runs at 30 frames a second on their phone |
| 1 | Live room and movie relay | Discord sign-in, alliance check, 50 + 8 places, walking, name tags, text chat with staff controls, staff and alliance lists, privacy notice, basic screen sharing with the host upload check | 58 test connections move and watch for 2 hours inside the free limits; person 51 waits; staff still enter |
| 2 | The world | Full 3D map, dressing room, garage, seats, phone controls, saved looks | Runs at 30 frames a second on a mid-range phone with 58 avatars |
| 3 | Movie night | Food and splats, fullscreen option, quality choice, full admin panel, Umami statistics with its off switch, all launch safeguards | A pilot with 10–15 real members on mixed devices finds no blocking bug |

Milestone 3 is the first public release. If the movie relay fails its test in milestone 1, the YouTube Live backup replaces it before milestone 2 starts.

## Acceptance tests

- [ ] Someone who picks an alliance they don’t belong to is refused, told why, and can pick again. An account in none of the six never gets in.
- [ ] With 50 members inside, member 51 waits, and 8 whitelisted staff still enter. A 59th person never gets in.
- [ ] Two members trying for the last place at the same moment: exactly one enters.
- [ ] A member who sends fake movie video or a fake movie-control message from the browser console is refused, and it is logged.
- [ ] Switching off an allied server removes its members within 60 seconds.
- [ ] Name tags show picture, display name and clan name, including names with emoji and non-English letters.
- [ ] A chat message with emoji reaches everyone inside within 1 second, and newcomers don’t see older ones.
- [ ] A muted person can’t write, even after leaving and coming back. A member who sends fake delete, clear or mute commands is refused, and it is logged.
- [ ] A member cannot walk into the snack bar or onto the crew terrace, or take a seat in its cars, even by sending fake messages from the browser console. Staff, admins and the owner can.
- [ ] Two people cannot sit in the same seat, and someone who loses their crew role while on the terrace is put back at the entrance.
- [ ] Avatar, food, seating and car changes appear to everyone within 1 second.
- [ ] When the host pauses, plays or skips, every viewer sees it within 8 seconds, and viewers stay within 2 seconds of each other.
- [ ] Everything works by touch on an iPhone, an Android phone and a tablet.
- [ ] “Delete my data” removes the profile, and the next sign-in starts fresh.

* [ ] The Fullscreen button appears on looking at the screen, hides after 3 unused minutes, stays hidden while the person keeps looking, and returns after they look away for 2 seconds and look back.
* [ ] Entering and leaving fullscreen never pauses, restarts or desyncs the movie, on a computer, an iPhone, an Android phone and a tablet.
* [ ] A host with 4 Mbps of upload sends High and Low, one with 2 Mbps sends Low only, and one with 1 Mbps is advised not to host.
* [ ] A second admin in another country takes over hosting without anyone leaving the room.
* [ ] The owner adds a Discord ID as staff, and that person can use a staff place within 60 seconds. Removing the ID takes the access away just as fast.
* [ ] With Umami switched off, no page contacts Umami within 60 seconds, and sign-in, the live room and the movie still work.
* [ ] With Umami switched on, nothing sent to it contains a Discord name, ID or picture.
* [ ] The privacy summary shows before “Continue with Discord”, and the full notice opens without signing in, from every page and inside the 3D world.
* [ ] Every outside service that a browser contacts while using the site is named in the notice.

## Risks

| Risk | What we do |
| --- | --- |
| The free plan can’t process 58 people’s updates fast enough | Load-test in milestone 1; lower the update rate; fall back to Render |
| Free limits run out during a long event | Automatic slowdown at 70%, a usage meter in the admin panel, and the daily reset at 08:00 Singapore time |
| Free plans change | Keep game rules separate from Cloudflare-specific code so the room can move |
| The free plan can’t relay the movie to 57 viewers, or Cloudflare limits it | Test in milestone 1; split viewers across relays; lower the quality; switch to YouTube Live |
| A host’s connection is slow or drops | Check upload before each share; send Low only on slower lines; let another admin take over |
| Playing films without permission | Admins confirm they have the right to show each film; host, title and time are logged |
| Artix Entertainment, the maker of AQW, objects to “AQW” in the site’s name | Show the disclaimer, use no AQW logos or artwork, and keep the name in one setting so it can be changed quickly |
| Artwork takes longer than code | Expected, because 3D models are the largest job. Start with free model packs and fewer outfits and cars, then replace and add pieces later |

## Open questions

Nothing blocks the build. The owner can fill these in later:

- [ ] Discord server IDs for Raven, Solaris, Vanaheim, Stormforged, Oath and Alter, needed before members can enter
- [ ] Discord user IDs of staff and admins
- [ ] A public contact for privacy questions, such as a new email address or a Discord support channel, needed before the first members sign in

# Security checklist

Of the 70 baseline safeguards, 48 are required, 3 are deferred and 19 don’t apply. One proposed addition, #71, is also required. Numbers match [Current Software Security Safeguards (2026)](https://claude.ai/artifact/C2aQ1KqbooiY1Px5LKU9ge), as of 9 December 2026. Nothing is built yet, so “required” means planned, not done.

## Required

| # | Safeguard | How this site applies it |
| --- | --- | --- |
| 1 | Phishing-resistant sign-in | Discord handles sign-in; owner and admins are told to use a passkey there |
| 2 | Two-factor for admins | Staff and admin tools refuse accounts whose Discord `mfa_enabled` is off |
| 3 | No default passwords | No passwords exist; the first owner is set by a server secret |
| 5 | Limit failed sign-ins | Limits per address on sign-in and room-join requests |
| 6 | OAuth sign-in | Server-side code exchange with a one-time `state` value, and PKCE if Discord accepts it for this app type |
| 7 | Session management | Random session ID in a Secure, HttpOnly cookie; new at every sign-in; 60 minutes idle, 12 hours maximum |
| 8 | SameSite cookies | Session cookie Strict; the short-lived sign-in cookie Lax so Discord’s redirect works |
| 9 | Server-side access checks | Every request and room message is checked against the role table; anything unlisted is refused |
| 10 | Least privilege | Only `identify` and `guilds` from Discord; no bot; movie control is a separate switch |
| 12 | Outbound request limits | The server contacts Discord only and never fetches a pasted link. Browsers fetch GIFs from KLIPY themselves |
| 13 | Parameterized queries | All database calls use bound values |
| 14 | Allowlist validation | Strict formats for every message: known avatar parts, positions inside the map, movie pieces only from the current host and within the size limit |
| 15 | Output encoding | Discord names are shown as plain text, with hidden and direction-changing characters removed |
| 16 | Strict content security policy | Per-request nonce; outside scripts and connections only to Umami, and only while it is switched on; no frames, or YouTube only if the backup is in use; images only from this site, Discord and KLIPY; GIF searches only to KLIPY |
| 17 | Trusted Types | On in report-only mode first, then enforced once the game engine and YouTube player pass |
| 18 | Cross-site request protection | Custom header plus Fetch Metadata checks on every change |
| 20 | Subresource Integrity | All scripts are bundled and served from this site, except Umami’s and YouTube’s, which their makers update and so can’t be pinned |
| 21 | HTTPS only | HSTS on; preload only if the site gets its own domain |
| 22 | TLS 1.3 | Provided by Cloudflare; confirm at launch |
| 23 | Post-quantum key exchange | Provided by Cloudflare for browsers that support it; confirm at launch |
| 24 | Encryption at rest | Provided by Cloudflare storage; confirm at launch |
| 25 | Vetted cryptography | Built-in Web Crypto only; session IDs are stored hashed |
| 27 | No secrets in code | Discord secret, owner ID and the key to the locked characters live in Cloudflare secrets |
| 28 | Secret scanning | GitHub secret scanning with push protection |
| 29 | Short-lived credentials | Cloudflare builds directly from GitHub, so no deploy token sits in GitHub |
| 31 | Threat modelling | One page, reviewed at the start of each milestone |
| 32 | Code review | Every change goes through a pull request, with extra care for sign-in, roles and room code |
| 33 | Static analysis | CodeQL on each pull request |
| 34 | Dynamic testing | OWASP ZAP baseline scan against the test site before each release |
| 35 | Fuzzing | Random and malformed messages sent to the room’s message reader |
| 37 | Memory-safe language | TypeScript throughout |
| 39 | Secure defaults | New servers, admins and movie rights start switched off |
| 40 | Fail closed | If Discord or the database can’t answer, entry is refused with a retry message |
| 41 | Software bill of materials | Generated on each release |
| 42 | Dependency scanning | Dependabot alerts |
| 43 | Current dependencies | Weekly updates after the waiting period in #63 |
| 46 | Integrity of data | Messages must match a schema; unknown fields are dropped |
| 47 | Lookalike-package defences | Lockfile committed; exact versions; new packages reviewed by name |
| 49 | Security logging | Refused entries, role failures, rate-limit hits and admin actions, without tokens or full messages |
| 50 | Visible audit log | Admins see the history in the admin panel |
| 51 | Incident plan | One page: close the room, sign everyone out, replace secrets, tell members |
| 52 | Timely patching | Critical fixes within 48 hours |
| 53 | Vulnerability disclosure | `SECURITY.md` and `security.txt` with a contact |
| 63 | Dependency cooldown | No package release younger than 7 days, except urgent security fixes |
| 66 | Install scripts off | Blocked by default; exceptions reviewed |
| 67 | Third-party script inventory | Two at most: Umami statistics, with the owner’s off switch, and YouTube’s player, only if the YouTube Live backup is in use |
| 68 | Automatic certificates | Issued and renewed by Cloudflare |
| 70 | Hardened build pipeline | Read-only workflow tokens, pinned actions, no secrets for outside pull requests |
| 71 (proposed) | WebSocket protection | See “Protecting the live room” in the PRD |

## Deferred

| # | Safeguard | Reason | Risk accepted |
| --- | --- | --- | --- |
| 19 | Cross-origin isolation | Full isolation can stop the YouTube player loading; the opener policy half is used now | Slightly weaker separation from other pages |
| 36 | Penetration test against ASVS 5.0 | No budget; a self-check against ASVS level 1 replaces it | Some flaws may be missed |
| 64 | Integrity-Policy header | Umami’s and YouTube’s scripts can’t be pinned; use report-only while either is in use | A changed Umami or YouTube script would run until it is switched off |

## Doesn’t apply

| # | Safeguard | Reason |
| --- | --- | --- |
| 4 | Password rules | The site has no passwords |
| 11 | Zero trust architecture | Meant for company networks; #9 and #10 cover this site |
| 26 | Cryptography inventory | Only built-in browser and platform cryptography is used |
| 30 | Formal NIST secure development framework | Too heavy for a one-person project; #31 to #35 carry the useful parts |
| 38 | C/C++ protections | No C or C++ code |
| 44, 45, 48 | Artifact signing, build provenance, VEX | No software is distributed to others |
| 54, 55 | CVE publishing, EU Cyber Resilience Act reporting | Believed out of scope for a non-commercial hobby site; recheck if it earns money or is sold in the EU |
| 56–62, 69 | AI and agent safeguards | The site has no AI features |
| 65 | Isolating untrusted code | Users can’t upload or run code |

## Research on 31 December 2026

Eight security topics were searched: OWASP editions, WebSocket security, npm attacks, Cloudflare Workers practice, EU and US rules, browser protections, OAuth and GitHub Actions. No baseline item was found to be outdated. No list is ever complete.

| Finding | Type | Evidence |
| --- | --- | --- |
| Add #71: protect WebSockets with an origin allowlist, checks on every message, size and rate limits, and connection caps | New | [OWASP WebSocket Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet), [CWE-1385](https://cwe.mitre.org/data/definitions/1385.html) |
| #6: keep OAuth tokens on the server, never in the browser | Stronger form | [RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html), August 2026 |
| #70: GitHub blocks `pull_request_target` by default in public repositories from 2 December 2026 | New default | [GitHub changelog](https://github.blog/changelog/2026-09-17-workflow-execution-protections-in-github-actions-generally-available/), [Socket](https://socket.dev/blog/github-to-block-pull-request-target) |

The OWASP cheat sheet and RFC 10017 (first two-thirds) were opened and read. The CWE, GitHub and Socket entries rest on search extracts and should be opened before the baseline is changed. Items marked “confirm at launch” come from general knowledge of Cloudflare and were not checked.
