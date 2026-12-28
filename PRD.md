# Pixel clock: product requirements

Last updated: 27 December 2026. Source: the project chat, the prototype and the code.

How to read this file:

- **Decided**: the owner asked for it or answered a question about it.
- **Default**: proposed in the chat and built into the prototype. The owner has not confirmed it, so it can change freely.
- **Open**: needs an answer. Open questions are listed in section 9.

Visual rules are in `design.md`. Technical rules are in `CLAUDE.md`.

## 1. Summary

A desk clock on an old phone. It rotates through time, weather, power outages, the next calendar event and remaining Claude limits, and interrupts the rotation when an air-raid alert starts.

The idea came from a Threads post about a customised Ulanzi TC002 LED clock. The owner chose to try it on a phone first, before buying or building hardware.

## 2. Goals

- See the time and the current alert status at a glance from 2 to 3 metres.
- Know about a power change an hour ahead.
- See the next event and its reminders without picking up the main phone.
- Find out which screens are useful before spending money on hardware.

## 3. Scope

**In the first live version**

- Time and date
- Real weather for Vynnyky

**Next, one source at a time**

- Air-raid alerts, yellow and red levels
- Power outages
- Calendars: personal (iCloud) and work (Google)
- Remaining Claude limits

**Out of scope for now**

- Sound of any kind (decided)
- Notifications about Claude limits (decided)
- Threat radar with distance and direction (default: no reliable open data source was confirmed)
- LED hardware: revisit after the phone test

## 4. Device

- Phone: Sony Xperia P, 960 x 540 screen, Android 4.1.2. Tested on 28 December 2026: the page shows the time and date correctly, and one tap opens it in full screen.
- Browser: Firefox 68.11, installed from Mozilla's archive.
- Opera Mini is already installed, but it is not suitable for the clock: in its data-saving mode Opera's servers run the page and pause scripts about 5 seconds after loading, so the time would freeze. It can be used to download Firefox.
- The battery is old and cannot be removed. Do not leave the phone charging unattended, and stop using it if it heats up or swells.
- Do not sign in to mail or Google on this phone. The server reads private sources; the phone only displays the result.

## 5. Display logic

### Rotation

Decided: the clock is first and the weather is second. Default: the order of the other slides.

1. **Clock**: shown always.
2. **Weather**: shown when current weather data is available.
3. **Power**: shown from one hour before an outage until power returns.
4. **Event**: shown when there is an upcoming event.
5. **Limits**: shown when Claude limit data is available.

Decided timing: clock 20 s, every other slide 10 s.

### Air-raid alert

Decided:

- An alert overrides everything and appears as a full-screen notification.
- While it lasts, there is no alert slide. Every slide gets a coloured frame instead.
- There are two levels, yellow and red, and the alert screens show which one is active.
- The alert screen contains only the word ТРИВОГА. No time, no second line.
- Location: Vynnyky, which belongs to the Lviv urban hromada, Lviv Raion, Lviv Oblast. It is a fixed setting, and the owner may change it later.

Default:

- The full-screen notification lasts 30 s.
- A change of level is announced again as a new notification.
- When the alert ends, the frame disappears and ВІДБІЙ shows for 15 s.
- The clock checks the hromada, its raion and its oblast, and shows the highest level found. Alerts are often declared for the larger area, so checking the hromada alone could miss one.
- An unknown level counts as red.

What the levels mean, as researched in the chat: yellow is a strike drone threat; red is a missile, combined, or mass drone threat. Yellow does not mean safe. Recheck the official rules before the alert goes live.

### Power outages

Decided:

- The outage group is 5.1.
- The slide joins the rotation one hour before power goes off and stays for the whole outage.
- Notifications appear one hour before power goes off and one hour before it comes back.

Default:

- Before the outage, the slide shows ВИМКНУТЬ and the time. During it, УВІМКНУТЬ and the expected time.
- The notification lasts 15 s.

Dependency: the router needs backup power. Without Wi-Fi the clock cannot receive updates during an outage.

### Calendar

Decided:

- The next event is a slide in the rotation.
- Notifications follow the reminder settings of each event.
- Both time and title are shown.
- Two calendars: personal in iCloud, work in Gmail. Both show full titles.

Default:

- Each reminder on an event triggers its own 15 s notification.
- Long titles scroll.
- All-day events, cancelled events and declined invitations are skipped.
- The slide appears only for events today or before noon tomorrow.

### Claude limits

Decided: show what remains on this account. Slide only, no notification.

Default: remaining percent for the 5-hour and 7-day windows. At 20% or less the number turns orange. At zero, the slide alternates with the reset time. Data older than an hour turns grey. Once a window has reset and no newer report has arrived, its number is replaced with `--`.

Source: a small helper on the owner's Mac asks Claude Code for the account's usage every 10 minutes and sends only percentages and reset times. Usage from every device on the same account is included. The Mac must be awake and online; otherwise the numbers age as described above.

### Notification priority (default)

Alert, then all-clear, then power, then event. A more important notification interrupts a less important one, which returns afterwards.

### Night (decided)

From 23:00 to 07:00 the screen dims and shows only the clock and alerts.

### Lost connection (default)

If alert data is older than 2 minutes, the frame turns grey and dashed, only the clock is shown, and the bottom line reads НЕМАЄ ЗВ'ЯЗКУ.

If the clock gets no answer from the server for 15 minutes, the weather, power and event slides are hidden and the clock slide shows НЕМАЄ ЗВ'ЯЗКУ in place of the date. Reminders of the last known event still appear. The clock keeps trying, at least once a minute, and drops a request that gets no answer in 20 seconds.

### Touch (default)

A tap closes the current notification, or opens full screen if there is none. A swipe changes the slide. A shortcut on the home screen opens the clock in full screen without a tap.

## 6. Safety and privacy requirements

- The clock supplements official warnings. The alert app on the main phone stays on, with sound: this clock is silent and will not wake anyone.
- The clock must never imply "no alert" when alert data is missing or old.
- Test alerts must never appear on the public site.
- Decided: the page is public for now, including after the calendars are connected. The owner will not share the link.
- Known risk: anyone who finds the address can read event titles and times, work meetings included. Suggested safeguard: a secret key in the link, which needs no login on the phone.
- Tokens and passwords live only in Netlify settings.
- Decided: the work calendar may be connected with full meeting titles. The owner confirmed the employer allows it.

## 7. Success criteria (default)

- The Sony phone runs the clock for a week without crashing or overheating.
- Every slide reads correctly from 2 to 3 metres, by day and at night.
- Alert start, level and end match the official app throughout the test week.
- At the end of the week the owner can say which screens to keep and whether to build hardware.

## 8. Status and plan

**Done**

- Interactive prototype with test data for every state: https://claude.ai/code/artifact/f7852f6a-8ce4-4265-8650-8ec0e30b1359
- Production page and weather function, in the public repository https://github.com/oksana-product-designer/pixel-phone. Live on Netlify since 27 December 2026 with time, date and Vynnyky weather.
- The live address opens without login; previews still require it. The address is left out because this file is public.
- Next event from the personal (iCloud) and work (Google) calendars, connected on 28 December 2026.

**Next**

1. Connect the repository to the Netlify site, so that changes publish by themselves.
2. Turn off the Netlify badge.
3. Connect alerts. Request the token from devs.alerts.in.ua early, because approval may take time.
4. Connect power outages.
5. Connect Claude limits.
7. Test for a week, then decide on hardware.

## 9. Open questions

None at the moment.
