# Pixel clock

Desk clock on an old phone: a static page plus one Netlify function. Read `PRD.md` for behaviour and `design.md` for visuals before changing either. They separate the owner's decisions from defaults; ask before changing a decision.

## Working with the owner

- The owner is a senior product designer. Explain code changes in plain words.
- Reply in the language the owner writes in, briefly, without em dashes.
- Interface copy is Ukrainian.

## Hard rules

1. Never show or imply "no alert" when alert data is missing, old or failed.
2. Never publish `demo/`. Its test alert looks real.
3. Secrets live only in Netlify environment variables. Never in code, the repository or chat.
4. The page and `/api/state` are public for now, calendar included (owner's decision, 27 December 2026). Send the clock only what it displays: title, start and reminders. Never attendees, descriptions, locations or meeting links.
5. Code in `public/` must run on Firefox 68 (Android 4.1): no `?.`, `??`, container queries, `aspect-ratio`, `dvh`, pointer events (use touch, mouse and click), or libraries. `test/firefox68.test.mjs` checks part of this.
6. One typeface. Red and yellow are for alerts only.

## Structure

- `public/index.html`, `font.js`, `clock.js`: the page, the glyphs, the logic and drawing
- `public/manifest.webmanifest` and icons: let the home screen shortcut open the clock full screen
- `netlify/functions/state.mts`: `GET /api/state`, the only endpoint the clock calls
- `netlify/functions/limits.mts`: `POST /api/limits`, receives Claude usage from the Mac helper
- `netlify/lib/`: one file per data source: `weather.mts`, `limits.mts`, `icloud.mts`, `work.mts`. `events.mts` picks the next event from calendar files and is meant for every calendar
- `netlify/functions/work-calendar.mts`: `POST /api/work-calendar`, receives work events from the Google script
- `google/`: that script and its manifest. The clock's address is a placeholder here
- `mac/limits.mjs`: background helper for the owner's Mac: `check`, `install <address>`, `uninstall`
- `test/`: Node tests
- `demo/index.html`: prototype with buttons for every state. Open it directly in a browser

## Commands

- `npm test` (Node 22.18 or newer)
- `npx netlify dev` runs the page with the function

## Data contract: `GET /api/state`

Times are epoch milliseconds. `null` means the source is not connected, and its slide is hidden.

```
now, offset   server time, Kyiv offset in minutes (the phone's clock is not trusted)
weather       {temp, icon: clear|moon|cloud|fog|rain|snow|storm, text}   connected
alert         {level: none|yellow|red}                                   not connected
light         {change: off|on, at}                                       not connected
event         {title, start, reminders: [ms]}                            the earlier of iCloud and work. Connected
limits        {five, week, reset, checkedAt}   remaining percent, 5-hour reset, time of last report. five or week is null when unknown   built, null until a helper reports
```

## Fix before connecting alerts

`clock.js` breaks hard rule 1 in three cases. They cannot occur while `alert` is always `null`.

1. **False all-clear.** If `alert` changes from `red` or `yellow` to `null`, the clock shows ВІДБІЙ. Reproduced by running `take()` with both values. Only an explicit `level: "none"` may end an alert.
2. **Old data looks fresh.** `offline()` measures time since the last successful `/api/state` response, not the age of the alert data. Add the time of the last successful check to `alert`, and compare against that.
3. **Failed first load.** Before the first response, `alert` is unknown but the clock looks normal. Show НЕМАЄ ЗВ'ЯЗКУ until alert data arrives.

Suggested contract: `alert: {level, checkedAt}`, with `level: "unknown"` when the source fails. Keep `null` for "not connected" only. Keep this apart from an active alert whose level is not given: that one counts as red. Write tests for all three cases first.

## Data sources

Details below come from earlier research in the chat. Check current documentation before building.

- **Weather**: Open-Meteo, no key. Cached for 10 minutes. Coordinates for Vynnyky are constants in `weather.mts`.
- **Alerts**: alerts.in.ua API, token in `ALERTS_TOKEN`. Take the highest level among Lviv urban hromada, Lviv Raion and Lviv Oblast (Vynnyky belongs to all three). The clock polls every 30 s once alerts are connected; check the limits of both the API and the Netlify plan.
- **Power**: Lvivoblenergo schedule for group 5.1 (Vynnyky, Lviv Oblast). Source not chosen; expect it to be the least stable.
- **iCloud calendar**: CalDAV. `ICLOUD_EMAIL` and `ICLOUD_APP_PASSWORD` (an app-specific password) in Netlify. Checked every 5 minutes, hidden after 30 minutes without an answer. The password is sent only to `icloud.com` over HTTPS. Never log titles. Known limit: only the next event is sent, so a long reminder on a later event is missed while an earlier event is next.
- **Work calendar**: `google/work-calendar.gs` runs in the owner's work Google account every 10 minutes and sends titles, start times and pop-up reminder times, out-of-office events included, to `POST /api/work-calendar`. Chosen by the owner on 28 December 2026, because the calendar has no secret iCal address. The employer allows full titles on the clock. The key is made by the script; Netlify holds only its SHA-256 in `WORK_CALENDAR_KEY_SHA256`. Stored in Netlify Blobs, hidden after an hour without a report. If Google shows that an administrator blocks the script, stop and ask the administrator; do not work around it. Never make the calendar public.
- **Claude limits**: `mac/limits.mjs` runs `claude -p "/usage"` every 10 minutes and sends only percentages and reset times. The command calls no model and covers the whole account, whichever device is used. It reads the documented `usage_report` field, whose shape is marked experimental, so expect to adjust it. The key is made on the Mac; Netlify holds only its SHA-256 in `LIMITS_KEY_SHA256`. The last report is stored in Netlify Blobs. The status line was rejected because it runs only in terminal sessions. Do not use the undocumented login-token method.

Keep location and outage group in one settings file, so that a move needs one edit.

## Built differently from the PRD

Described in `PRD.md` but missing from the code:

- power slide for the whole outage (decided). `lightSoon()` currently hides it until one hour before power returns. Show the slide whenever `light.change` is `on`, and keep the one-hour rule for notifications

## Deployment

- Repository: https://github.com/oksana-product-designer/pixel-phone, not connected to the Netlify site yet. The first version was uploaded directly on 27 December 2026. Never write the site address in this repository: the owner does not want to share it. The repository is public (owner's decision): never commit keys, passwords, calendar data or real event titles.
- The live address is public, approved by the owner on 27 December 2026. Preview deploys still require Netlify login.
- Netlify injects a badge in the bottom right corner. The owner turns it off in Netlify: Project configuration, General, Powered by Netlify badge. Do not hide it in code.

## Before calling a change done

1. `npm test` passes.
2. The changed screen was checked in a browser at 960 x 540, with the alert frame on and in night mode.
3. Changes to alert logic cover: start, level change, end, source failure and lost connection.
4. If behaviour or visuals changed, `PRD.md` or `design.md` was updated in the same commit.
5. Anything not tested on the Sony phone is reported as not tested there.
