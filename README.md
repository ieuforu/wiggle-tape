# Wiggle Tape

**Draw a line. Make it sing. Pass it on.**

A cat, a frog, a bunny and a chick sing the shapes you draw. Try giving the cat a roller coaster of a melody, then bend a single frog note until the two sound good together.

[Play now](https://wiggle.selena.ink/) · [Give the cat a bassline](https://wiggle.selena.ink/t/a000000000000001) · [中文说明](README.zh-CN.md) · [Run locally](#run-locally) · [Pass a tape](#pass-a-tape) · [Builds](https://github.com/ieuforu/wiggle-tape/actions/workflows/ci.yml)

![A red cat follows a new melody, a green frog bends a note, then the four voices loop together](docs/wiggle-tape.gif)

*The preview is silent. Open the player to hear the choir.*

## Remix someone's drawing

Open [First meow](https://wiggle.selena.ink/t/a000000000000001) and press play. The cat has a melody. Draw a bassline for the frog, hit **Share**, pick the next singer and choose **Post public remix**. Send the short link to a friend. **Tree** lets you hear what each player added.

- **Wall → Latest** shows the newest 60 recordings. **Daily jam** groups today's takes by your local date. **My posts** finds your recordings in this browser.
- A public recording includes the score, optional display name, invitation, cover and remix relationship. Display names are unverified. The site uses an HTTP-only browser cookie to manage your posts. Clearing it removes your ability to delete them.
- Open **•••** to remove a recording or report and hide someone else's. Existing remixes remain playable. Public links work while the site hosts the recording.
- **Copy unlisted link** puts the score in the URL fragment. Anyone with the link can play and forward it. The editor doesn't post it to the wall.

## Play offline

Sign in to GitHub, open the latest successful [main build](https://github.com/ieuforu/wiggle-tape/actions/workflows/ci.yml?query=branch%3Amain+event%3Apush) and download **wiggle-tape** under Artifacts. Unzip it and open `index.html` in Chrome. The player includes the instruments, graphics and fonts.

- **Draw** along the dotted line to fill the missing part. Move up for higher notes. Release to hear all four voices loop.
- **Bend** a line to change just a few notes. Tap a face to hear its voice. Switch to **Synth** for instruments.
- **Replay** your last eight edits in time with the beat, then save a video. A tape without drawing history plays back voice by voice.
- **Daily jam** gives everyone on the same calendar date the same starting tune. Your studio draft stays separate.

You can also select a voice with **1–4**, focus the canvas and press **Enter** to draw with the arrow keys. Press **Enter** again to finish or **Esc** to cancel.

## Pass a tape

1. Pick **Share**, choose a part for your friend and select **Download playable HTML** (under **Files and tape codes** on the public site).
2. Send them the file. They can open it offline, redraw a part and pass their version on. If they already have the player, send a tape code instead.
3. To share a performance, choose **Export** for a video or a WAV loop. Video format depends on browser support for MP4 or WebM.

A shared file carries the score and the invitation. Your drawing history and saved drafts stay in your browser.

## Run locally

Use Node.js 24 or 26 with npm. The local server adds a SQLite wall for exploring remix branches.

```sh
git clone https://github.com/ieuforu/wiggle-tape.git
cd wiggle-tape
npm ci
npm run build
npm start
```

Open [Wiggle Tape](http://127.0.0.1:5173/) and try **Wall → First meow → Tree**. Pick a branch and click **Play lineage** to hear each change from the first solo onward. Choose **Remix** to add your own version.

The wall listens on loopback only. Its links work on your computer. Keep the server local. It stores tapes in `.tapes/wall.sqlite` and uses a browser cookie to recognize the creator of a recording. Set `TAPE_DIR` or `PORT` to change the storage folder or port.

## Host a shared wall

Build the single Go executable with Node.js 24 or 26 and Go 1.26 or later.

```sh
npm ci
npm run build
go test ./...
CGO_ENABLED=0 go build -trimpath -o wiggle-tape .
./wiggle-tape
```

Open [the shared wall](http://127.0.0.1:5174/). For development, `npm run social` rebuilds and starts it. The binary embeds the editor, four singers and six studio examples. It writes to `.tapes/social.sqlite` in WAL mode, separate from the local Node library.

For public hosting, set `ORIGIN` to your exact HTTPS origin without a trailing slash, set `PORT` and point `TAPE_DIR` at persistent writable storage. Keep the listener on loopback behind a reverse proxy such as Caddy that supplies the client IP. Back up the SQLite database with its backup API or stop the service before copying its directory.

The wall limits writes by visitor and IP and caps a family at 250 tapes and 100 rounds. The initial site limit is 10,000 recordings. Reports hide the item for that visitor immediately. Site owners can review reports locally with `./wiggle-tape -moderate reports` and run `-moderate hide:ID` or `-moderate restore:ID` with the same data directory.

## Development

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite editor without the wall or standalone file export |
| `npm test` | Check the score format, sound, gestures, daily tunes, replays and remix trees |
| `npm run build` | Type-check and bundle the offline player into `dist/index.html` |
| `node scripts/trailer.mjs preview.mp4` | Render a 16-second performance with FFmpeg installed |

The [gesture editor](src/gesture.ts) turns pointer movement into curves. The [choir](src/choir.ts) synthesizes voices locally, and the [canvas renderer](src/art.ts) animates the singers. [Replay](src/replay.ts) combines the saved edits with the final mix.

## License

Wiggle Tape is available under the [MIT License](LICENSE). The standalone player includes [Mediabunny](https://github.com/Vanilagy/mediabunny/tree/v1.66.8) under MPL 2.0 and the Fredoka and Nunito fonts under SIL OFL 1.1. The build embeds their license texts.
