# Polesitter

A daily rarity-trivia lap. Seven prompts, seven sectors, one of 78 championship circuits. Each sector asks for a driver, constructor, or country from Formula 1 history. Rarer correct answers are faster. Wrong answers and timeouts cost time. Every player gets the same circuit and prompts on the same day.

Unofficial fan project, not affiliated with any championship, team, or driver.

> **Status: pre-launch.** The game works end to end locally, but the rarity figures are estimates, the privacy note isn't written, and the licensing paperwork for the display fonts should be kept on file. See [Before launch](#before-launch) and [TODO](#todo).

---

## Contents

- [How a lap works](#how-a-lap-works)
- [Scoring](#scoring)
- [Architecture](#architecture)
- [Run it locally](#run-it-locally)
- [Deploy the web game (GitHub Pages)](#deploy-the-web-game-github-pages)
- [Configuration](#configuration)
- [Project layout](#project-layout)
- [Client behaviour](#client-behaviour)
- [Accessibility](#accessibility)
- [Privacy](#privacy)
- [Known issues](#known-issues)
- [Before launch](#before-launch)
- [TODO](#todo)
- [Credits and third-party data](#credits-and-third-party-data)
- [License](#license)

---

## How a lap works

1. **Start.** The page asks the API for today's lap. The puzzle is the local calendar day, so everyone in the same time zone gets the same lap. The API chooses the circuit and seven prompts.
2. **Each sector.** Press *Start lap* or *Next sector* to start the clock (20 seconds). Type an answer and press **Enter**:
   - A typed prefix completes to the top suggestion first. Press Enter again to lock it. This is the same as Tab to accept, then Enter.
   - An exact match locks the answer.
   - A near miss counts if one answer is clearly closest.
   - Anything else spins you off.
3. **Result.** Each sector shows its colour, time, and the share of players who gave that answer (an estimate).
4. **Finish.** After seven sectors you get a lap time, a rank (Pole position, Podium, Points finish, Midfield, or Backmarker), and a share button that copies an emoji grid.

A new lap opens each day. Reloading the page resumes the lap you're on.

## Scoring

The score is computed on the server. The browser only shows it.

    p = share of players who gave the answer on the previous puzzle
    r = 1 - min(p / 0.40, 1)
    sector time = base * (1.15 - 0.20 * r)
    invalid or timeout = base * 1.15 + 5.000

Colour: purple when `r >= 0.90`, green when `r >= 0.60`, yellow otherwise. Red is an invalid answer or a timeout.

`base` is the circuit's base sector time. The lap time is the sum of the seven sector times. Rank cut-offs compare the lap time with the circuit's reference lap time (see `game/config.js` and `game/scoring.js` in the API repo).

## Architecture

    Browser (this repo)                       API (polesitter-api repo)
    ───────────────────                       ─────────────────────────
    index.html + js/                  HTTP    Vercel functions in api/
    shows what the server says   ───────────►  owns the clock, the answers,
    sends each answer                          the prompts and the scores
                                               │
                                               ▼
                                         Postgres (Neon) — laps, shares, hits

- The browser keeps no answer lists, no rarity numbers, and no circuit reference times. It gets the current prompt, the circuit outline, and the server's clock.
- The browser keeps only its lap id and personal stats (see [Privacy](#privacy)).
- The server is the only place that decides validity, timing, scores, and ranks.

## Run it locally

You need the API running somewhere (locally or deployed). Then:

1. Set `apiBase` in `js/config.js` to the API address (for example `http://localhost:3000/api`).
2. Serve this folder with any static server, for example:

       python3 -m http.server 8080

3. Open `http://localhost:8080`.

The page can't be opened straight from the file system, because the browser blocks requests from `file://` origins. The API's `ALLOWED_ORIGIN` must include the origin you serve from (`http://localhost:8080` in this example).

## Deploy the web game (GitHub Pages)

1. Push this repo to GitHub.
2. Settings → Pages → *Deploy from a branch* → `main`, folder `/ (root)`.
3. Note the origin, for example `https://yourname.github.io`. Put it in the API's `ALLOWED_ORIGIN`.
4. Set `apiBase` in `js/config.js` to the deployed API, then commit and push.

The site has a `.nojekyll` file, so GitHub Pages serves files that start with an underscore.

## Configuration

`js/config.js` holds everything the browser needs:

| Key | Purpose |
| --- | --- |
| `gameName` | Shown in the title and the share text. |
| `apiBase` | Address of the API, with `/api` on the end. Must be `https` on GitHub Pages. |
| `secondsPerPrompt` | Length of each clock. Must match the server's value. |
| `animSecondsAtBaseTime` | How long the car animation takes, relative to base sector time. |
| `storageKey` | Key for this device's saved data. Change it if the format changes. |

Server-side settings (`ALLOWED_ORIGIN`, `IP_SALT`, `MIN_SAMPLE`, `POSTGRES_URL`) are in the API README.

## Project layout

| Path | What it holds |
| --- | --- |
| `index.html` | The page: header, track, timing sheet, footer. |
| `js/config.js` | Settings (above). |
| `js/api.js` | One function that sends requests to the API. |
| `js/app.js` | The interface: start, questions, the clock, results, summary, stats. |
| `js/format.js` | Time formatting and the sector colour labels. |
| `js/storage.js` | This device's saved lap id and stats. |
| `css/style.css` | Styles, following `DESIGN.md`. |
| `fonts/` | Formula1 Wide/Bold/Regular (licensed, used with approval, see `THIRD_PARTY.md`) and Archivo fallback (SIL OFL, `fonts/OFL.txt`). |
| `DESIGN.md` | Visual decisions: the timing-tower look, the colours, the shapes. |
| `THIRD_PARTY.md` | Data and font sources and their licences. |

## Client behaviour

- **Clock.** The server gives a deadline. The browser corrects for its own clock offset when it draws the countdown. The clock stops at the deadline, and the server decides if a late answer counts (up to 1.5 seconds late).
- **Timeouts.** When the countdown reaches zero, the browser asks the server to close the sector. If the server says it's too early, the browser retries.
- **Double taps.** Buttons ignore a second tap within 350 ms of a screen appearing.
- **Suggestions.** Typing waits 120 ms before asking for suggestions. Tab or the right arrow accepts the highlighted suggestion. Up and down cycle through suggestions.
- **Reloads.** A reload asks the server for the current lap state. The clock continues from the server's deadline, so reloading doesn't reset it.
- **Day change.** When the local date changes, the page starts the new day's lap.
- **Network errors.** If a request fails, the page shows a message and a Try again button, or keeps the input open to retry.

## Change the data
The game data (prompts, circuits, rarity) lives in the API, not in this repo. Changes are made there.

## Accessibility

- Every sector result has an accessible label with its colour and time.
- A live region announces each sector, the timer at 10 and 5 seconds, and the result.
- `prefers-reduced-motion` skips the car animation.
- The track's outline has a text label.

These haven't been tested with a screen reader. See [TODO](#todo).

## Privacy

What the game stores and where:

- **On the device:** the current lap id, the puzzle number, and personal stats (laps played, streak, best lap, rank counts). Nothing else.
- **On the server:** each answer, with the puzzle number and the lap. Each lap is tied to a keyed hash of the player's IP address and browser user agent. Raw IP addresses are not stored.
- **Not collected:** names, emails, accounts, cookies, or analytics.

The footer tells players this. The full privacy note is still to be written (see [TODO](#todo)).

## Known issues

- **Rarity is estimated.** The seed shares are placeholders. The server uses them until a prompt has enough answers (`MIN_SAMPLE`, default 50).
- **Some prompt wording is awkward.** For example, "from United Kingdom" should read "from Great Britain" or "from the United Kingdom".
- **The generator warns about one prompt.** `any-honda-1` has a data-only answer ("Spirit") that the hand-set shares don't cover.
- **Stats are personal and can be edited.** Stats live on the device, so they're not a reliable record.
- **No leaderboard or lap history.** Only the current lap is stored on the server.

## Before launch

- [ ] Publish the privacy note and update the footer to match it.
- [ ] Replace the estimated rarity figures, or confirm the seed shares are acceptable.
- [ ] Spot-check the answer lists. The generator uses F1DB results, which is the source of truth, but the prompt wording needs a read.
- [x] LICENSE (MIT) is included. Keep `THIRD_PARTY.md` next to it. Note the MIT license does not cover the Formula1 font files.
- [ ] Set `apiBase` to the deployed API.
- [ ] Set `ALLOWED_ORIGIN` on the API to the final GitHub Pages origin.

## TODO

**Gameplay**
- [ ] Improve awkward prompt wording, such as "from United Kingdom".
- [ ] Add a short "how to play" screen for first-time visitors.
- [ ] Add a difficulty or practice mode that doesn't affect the stats.
- [ ] Add an archive of past laps.

**Accessibility**
- [ ] Test with a screen reader (VoiceOver, NVDA) through a full lap.
- [ ] Check colour contrast for the purple, green, yellow, and red sector colours.
- [ ] Check keyboard-only play, including suggestion selection.

**Testing**
- [ ] Add browser tests (Playwright) for a full lap, a timeout, and a reload in the middle of a sector. Prototype scripts exist but aren't in this repo.
- [ ] Test on a range of phones.

**Quality**
- [ ] Remove the old `.sr` and unused CSS left from the browser-only version, if any.
- [ ] Consider moving the browser code into modules.

**Launch**
- [ ] Write the privacy note.
- [ ] Decide whether to keep the Vercel Hobby plan (free, personal and non-commercial use only).

## Credits and third-party data

- Circuit outlines and race results: [F1DB](https://github.com/f1db/f1db), CC BY 4.0. Circuit drawings by Jules Roy.
- Monza, Suzuka, and Silverstone outlines: [f1-circuits](https://github.com/bacinger/f1-circuits), MIT.
- Archivo typeface: [Omnibus-Type/Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1.

Full notices are in `THIRD_PARTY.md`.

## License

Code: MIT, see `LICENSE`. Formula1 fonts are not MIT: they are licensed separately (see `THIRD_PARTY.md`).
