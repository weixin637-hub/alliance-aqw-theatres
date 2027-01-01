# Alliance AQW Theatres

A 3D drive-in movie theatre in the browser for allied Discord communities.

> Fan-made, and **not** affiliated with or endorsed by Discord or Artix Entertainment.

**Status:** Milestone 0, the look test, is ready to try. You can walk around the drive-in, but sign-in, other people and real movies come later.

## What it is

Members of five allied Discord servers (Raven, Solaris, Vanaheim, Stormforged and Oath) meet in a desert drive-in at dusk, walk around as custom avatars, and watch a movie together. It is designed for 50 members plus 8 staff, on computers, phones and tablets, using only free services.

## Planned features

- **Watch together:** a host shares a browser tab, and it plays on the big screen for everyone.
- **Custom avatars:** choose a face, hair, outfit and accessories.
- **Your own car:** pick a type, color and theme, then park it and share it with a friend.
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

## Try the look test

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev
```

Then open <http://localhost:5173>. To try it on a phone that is on the same Wi-Fi, run `npm run phone` and open the "Network" address it prints. Click **Enter the drive-in**, then move the mouse to look and use W A S D to walk. Press Esc to get the cursor back. You can go inside the gas station shop and the snack bar. To see the snack bar's staff door refuse a member, add `?as=member` to the address.

**Test speed** tours the scene for 20 seconds and reports the frame rate.

All the models, signs and the short film on the screen are original and drawn in code.

## Roadmap

- [ ] **Milestone 0, look test:** a small 3D scene with the sky, cliffs, screen and three cars
- [ ] **Milestone 1, live room and movie relay:** sign-in, walking and screen sharing, tested with 58 connections
- [ ] **Milestone 2, the world:** the full map, dressing room, garage, seats and phone controls
- [ ] **Milestone 3, movie night:** food, fullscreen, admin panel and the first public release

## More detail

Read the [full product requirements document](docs/PRD.md).
