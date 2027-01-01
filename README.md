# Alliance AQW Theatres

A 3D drive-in movie theatre in the browser for allied Discord communities.

> Fan-made, and **not** affiliated with or endorsed by Discord or Artix Entertainment.

**Status:** Milestone 1 is being tested. Members can sign in with Discord, walk around together as avatars, chat with text, emoji and GIFs, and watch a movie that an admin shares from their browser.

## What it is

Members of six allied Discord servers (Raven, Solaris, Vanaheim, Stormforged, Oath and Alter) meet in a desert drive-in at dusk, walk around as custom avatars, and watch a movie together. It is designed for 50 members plus 8 staff, on computers, phones and tablets, using only free services.

## Planned features

- **Watch together:** a host shares a browser tab, and it plays on the big screen for everyone.
- **Text chat:** talk with emoji and GIFs in one shared box that saves nothing. Staff can delete messages and mute people.
- **Custom avatars:** people, elves, orcs, monsters and mechs. Talk to Sunny in the gas station's dressing room to choose yours.
- **Your own car:** pick a type, color and theme, then park it and share it with a friend.
- **Cars to sit in:** inside, on the hood or on the roof of any car in the lot, with nothing in the way of the movie, or on a stool at a barrel table.
- **Full screen:** look at the screen and press F to glide into the movie, with the chat beside it.
- **Crew terrace:** a rocky hill where staff, admins and the owner watch from eight luxury cars.
- **Food to throw:** grab popcorn, candy or tomatoes from the snack bar and aim at anything, including the screen.
- **Fullscreen and quality options:** each viewer chooses what suits their device and connection.
- **Members only:** Discord sign-in confirms that each person belongs to an allied server.

Only films the host has the right to show to a group should be played.

## Getting in

![Flowchart: sign in with Discord, pick an alliance, and have membership checked. Staff can still enter when all 50 member places are full.](docs/images/chart-26a112d32ddf34de.png)

## How it works

The browser sends requests, and the server checks each one. The movie travels through its own relay, so video never slows down movement.

![Architecture diagram: the browser connects to a live room, web server and movie relay on Cloudflare. The web server checks membership with Discord.](docs/images/chart-9b3bb9266823bc81.png)

## Planned tools

- **3D world:** Three.js, TypeScript, Blender
- **Hosting, live room and database:** Cloudflare Workers, Durable Objects, D1
- **Sign-in:** Discord OAuth2

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev
```

Then open <http://localhost:8787>. A pretend Discord lets you sign in as an owner, admin, staff or member without real accounts.

Click **Enter the drive-in**, then move the mouse to look and use W A S D to walk, with Shift to run. Press Enter to chat. Hold Alt to bring out the cursor for a moment, or press Esc to keep it.

To set up your own copy on Cloudflare, follow [the setup guide](docs/SETUP.md). Security decisions are in the [threat model](docs/THREAT-MODEL.md).

The world, signs and the short film on the screen are original and drawn in code. The characters are by [Quaternius](https://quaternius.com); see [avatars](avatars/README.md) for the packs and their licenses.

## Roadmap

- [x] **Milestone 0, look test:** a small 3D scene with the sky, cliffs, screen and three cars
- [ ] **Milestone 1, live room and movie relay:** sign-in, walking and screen sharing, tested with 58 connections
- [ ] **Milestone 2, the world:** the full map, dressing room, garage, seats and phone controls
- [ ] **Milestone 3, movie night:** food, fullscreen, admin panel and the first public release

## More detail

Read the [full product requirements document](docs/PRD.md).
