# Ostinato Web — local practice log

A no-build, offline-first browser port of the Ostinato practice log. It reuses the
same feature set, demo library and JSON backup format as the Android, iOS and
desktop apps, but runs entirely from static files with no server, package manager
or network access required.

## Run it

The fastest way is to open the page directly:

```bash
open index.html          # macOS
start index.html         # Windows
xdg-open index.html      # Linux
```

Because the scripts are plain global `<script>` files (not ES modules), the app
works from a `file://` URL. Everything is stored in `localStorage`, so your
practice history survives reloads and reopens.

If you prefer serving it (useful when testing on a phone over your local
network):

```bash
cd web
python3 -m http.server 4173
# then visit http://localhost:4173
```

Any static file host works — the app only needs the files in this folder.

## What is included

- **Practice Studio** — timestamp-anchored stopwatch, target-duration progress,
  routine queues, session notes, focus tags, mood rating and next-session goals.
- **Precision metronome** — Web Audio look-ahead scheduler with accents, mute,
  subdivisions, swing eighths, a 2 & 4 jazz preset, tap tempo and tempo markings.
- **Music stand mode** — full-screen oversized clock, BPM, beat indicators and
  pinned notes for reading at a distance.
- **Repertoire** — pieces, movements/sections, best vs. last BPM, target tempo,
  manual mastery status, keys, time signatures and practice notes.
- **Session Journal** — searchable history with per-session edit and delete.
- **Analytics** — weekly goal ring, consistency streak, 7-day rhythm, monthly
  practice heatmap, category/instrument/piece breakdowns, BPM progression chart
  and "rusty repertoire" alerts.
- **Data & settings** — Day / Night (Stage Amber) / OLED themes, calm accents,
  custom instruments and focus tags, teacher reports (7 / 30 days), sessions CSV,
  full JSON backup export/import and demo-library reload.
- **Cross-platform backups** — the export uses schema `v2`, the same shape as the
  Android, iOS and desktop apps, so backups round-trip between all versions.

## Data & privacy

- All data stays in this browser under the `localStorage` key `ostinato.web.v2`.
- No analytics, accounts, cookies, network requests or external assets.
- Clearing site data / browser storage removes the practice history, so export a
  JSON backup first (**Settings → Full JSON backup**).
- Backups include pieces, movements, sessions, routines, routine items, weekly
  goal and custom instruments/tags.

## File layout

```
web/
  index.html              app shell and script order
  assets/ostinato-icon.svg app icon used by the title bar and browser favicon
  css/styles.css          themes, responsive rail, cards, studio, charts, dialogs
  js/utils.js             constants, dates, formatting, CSV/backup helpers
  js/seed.js              the same musician demo library as the Android app
  js/store.js             localStorage state, CRUD, timer, queue, analytics, backup
  js/metronome.js         Web Audio metronome scheduling and beat events
  js/app-core.js          chrome, themes, dialog host, delegation, timer/metronome UI
  js/app-studio.js        Practice Studio view and its dialogs
  js/app-library.js       Repertoire and Session Journal views
  js/app-stats-settings.js analytics, settings and data exchange
  js/app-init.js          boots the app after every module registers
```

## Browser support

Any current Chrome, Edge, Firefox or Safari. The metronome needs the Web Audio
API (enabled by default). Screen wake-lock is best-effort and only used where the
browser exposes the Wake Lock API. If audio is silent, click **Start metronome**
once — browsers require a user gesture before audio can play.
