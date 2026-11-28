# Kitten to Cat

A 3D kitten for a hallway iPad that grows into a cat at real-life speed. A child looks after it for about five minutes a day: feeding, filling the water bowl, tickles, and a quick game with a laser dot or a feather. The window shows the real weather and time of day where you live, and a password-protected admin page lets a grown-up name the cat, change its looks and set the care rules.

## Run it

```bash
docker compose up -d --build
```

- Game (the iPad): `http://<server-ip>:8091/display/`
- Admin: `http://<server-ip>:8091/admin/` (user `admin`)

Set the admin password with the `ADMIN_PASSWORD` variable. In Dockhand, add it as a stack variable; the compose file falls back to `change-me`.

Without Docker: `npm install && ADMIN_PASSWORD=secret npm start` (Node 20+).

### Dockhand

Stacks → From Git → this repository, compose file `docker-compose.yml`, add the `ADMIN_PASSWORD` variable, Deploy. `pull_policy: build` makes every deploy rebuild from the latest code. The cat lives in the `kitten-data` volume, so redeploying never loses it.

## The iPad

1. Use a kiosk browser app (for example "Kiosk - fullscreen browser" or "Kiosk Launcher") pointed at the game address, so the status bar is hidden.
2. Settings → Display & Brightness → Auto-Lock → Never. Keep it plugged in.
3. Turn on Guided Access and triple-click to lock it to the app.
4. Tap the screen once after it starts: iPad only allows sound after a tap.

Older iPad struggling? Add `?fx=low` to the address for lower resolution and no shadows.

## How it plays

| | |
|---|---|
| **Feed** | The bowl fills, the kitten trots over and crunches its food |
| **Water** | The bowl fills, the kitten laps it up |
| **Tickle** | Stroke the kitten with a finger: it purrs, squints happily and hearts float up |
| **Play** | Drag a laser dot or a feather on a string; the kitten stalks and pounces. Play time per day is capped (3 minutes by default), then the kitten is tired |
| **Needs** | Food, water, love and play drain slowly over about a day, so once a day is enough |
| **Bedtime** | Between bedtime and waking time the kitten sleeps in its bed and the buttons rest |
| **Reminder** | At the reminder time, if today's care isn't done, a soft chime and a meow |
| **Gentle mode** | The cat never gets ill. If a day is missed it just gets sleepy and is extra pleased to see you |

The kitten grows continuously from 9 weeks old to grown-up at about a year (or about 3 months on "Faster", or stays a kitten). Its eyes start blue and change to their adult colour.

## Admin page

- **Today**: age, care streak, minutes of care against the daily goal, mood and needs, the week's care chart, and today's log.
- **Customise**: name, coat colour, pattern, eyes, fur, size when grown, ears, tail, collar and name tag, with six ready-made looks and a live 3D preview. A slider previews the cat at any age.
- **Care**: growing speed, daily goal, play limit, waking time and bedtime, gentle mode, reminder, sounds and volume. Holiday pause freezes needs and growing.
- **Weather**: search a town or UK postcode; preview the window at any time of day and in sun, cloud, rain or snow.
- **System**: reload screens, backup and restore, start again with a new kitten.

## How it works

- **Server** (`server/`): Fastify and SQLite. Owns the pet: needs, age, today's care, bedtime, holiday. Pushes updates to screens over a WebSocket. Fetches weather from Open-Meteo every 15 minutes, and geocodes with Open-Meteo or postcodes.io. No API keys.
- **Simulation** (`shared/sim.js`): needs drain at fixed rates and age grows at the chosen speed, both worked out from timestamps, so nothing is lost if the server or iPad restarts.
- **Game** (`public/display/`): three.js. The cat (`cat.js`) is built from code, with shell-textured fur, so every look option and every age is generated rather than drawn. The room (`room.js`) changes its window and lighting with the weather and time of day. Sounds are synthesised in the browser.

### Swapping in a professional cat model

`buildCat(options)` in `public/display/cat.js` is the only place the cat is made. A rigged `.glb` model (loaded with three.js's GLTFLoader) can replace it as long as it returns an object with the same `userData.refs` (head, eyes, tail, torso); the admin options can then drive its materials and morph targets.
