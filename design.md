# Pixel clock: design

Last updated: 28 December 2026. Values match the prototype and `public/clock.js`. "Decided" marks the owner's own choices; everything else is a default that can change.

## 1. Direction

Decided: minimal pixel style with large square pixels, and one visual language on every screen, notifications included.

Earlier directions were dropped: the 64 x 32 LED look with unlit dots, the pixel city, the flip board and the poster.

## 2. Grid

- 48 x 27 cells, landscape, 16:9.
- On the 960 x 540 phone screen, one cell is exactly 20 x 20 screen pixels.
- Each cell is drawn as an 18 x 18 square, which leaves a thin 2 px line between pixels.
- Unlit cells are plain black.
- The outer ring of cells is reserved for the alert frame, and the next ring stays empty.
- Content uses columns 2 to 45 and rows 2 to 24, counted from 0. That is 44 x 23 cells.
- Without a frame, letter tails on the bottom line may use row 25. When the frame is on, the bottom line moves up one cell so that tails stay clear of it. Nothing else moves.

## 3. Type

Decided:

- All letters and digits share one set of shapes on every screen.
- The bottom line is smaller than the top line. The owner confirmed that its size is fine from 2 to 3 metres.
- ТРИВОГА uses the same typeface as the main screens.
- Every letter body has the same full height. Tails and marks sit outside it and never make a letter smaller.

How it works:

- One typeface, letter body 7 cells high, straight corners, one-cell stroke. It covers Ukrainian and Latin letters.
- Tails of Д, Ц and Щ take one cell below the body. Marks of Й, Ї and Ґ take one cell above it. Й and Ї are 5 cells wide, so that a mark never touches the body.
- **Top line**: the same glyph doubled. 14 cells high, two-cell stroke, starts at row 2.
- **Bottom line**: single size. 7 cells high, one-cell stroke, starts at row 18, or 17 when the frame is on. Marks then sit right under the top line, in the one row between the lines.
- **Alert word**: single-size glyphs with cells 1.3 times larger, centred. ТРИВОГА fills almost the full width.
- Digits are 4 cells wide at single size. Letters vary from 1 (І) to 6 (Щ, Ю).
- Diagonals are one-cell steps. Strokes of Х and Latin X cross in a single cell, so the doubled letter never gets a solid block in the middle.
- Letter spacing is one cell, doubled on the top line.

Never add a second typeface or redraw one glyph for a single screen. The owner rejected mismatched digits three times.

### Text that fits

The limit is 44 cells. Longer bottom-line text scrolls at 14 cells per second after a 1.2 s pause, with a 14-cell gap before it repeats.

- Fits: УВІМКНУТЬ (43), ВИМКНУТЬ (41), НД 27 ГРУ (41), СНІГ 21:00 (41)
- Scrolls: НЕМАЄ ЗВ'ЯЗКУ (60), most event titles
- Top line: 00:00 takes 42 cells, so five characters is the practical limit

All copy is uppercase Ukrainian. Event titles are converted to uppercase.

## 4. Colour

Contrast is measured against the background each colour sits on.

**On black**

- Main text `#fff6e8`, 19.6:1
- Secondary text, date and clouds `#a9a3b5`, 8.6:1
- Weather text and precipitation `#9fe0ff`, 14.6:1
- Sun `#ffd98a`
- Power `#c39bff`, 9.5:1
- Event `#5fa8ff`, 8.5:1
- Low limit `#ff7a45`, 8.1:1
- Claude icon `#d97757`, 6.7:1
- Lost connection `#8d8896`, 6.1:1
- Yellow frame `#ffc800`, 13.5:1
- Red frame `#f01818`, 4.8:1

**Notification backgrounds**

- Red alert `#c4000c`, text `#fff6e8`, 5.8:1
- Yellow alert `#ffc800`, text `#120b05`, 12.6:1
- All-clear `#0f7a38`, text `#fff6e8`, 5.1:1
- Power `#5b2fa8`, text `#fff6e8`, 8.1:1
- Event `#123f94`, text `#fff6e8`, 9.1:1

Rules:

- Yellow and red belong to alerts only. This is why power is violet and low limits are orange.
- The alert level is shown by colour alone, because the owner wants a single word on that screen. Someone who cannot tell red from yellow would still see a dark screen with light text for red, and a bright screen with dark text for yellow. The frame has no such second cue.

## 5. Slides

- **Clock**: top, time in main text. Bottom, weekday, day and month in secondary text, for example НД 27 ГРУ. Without a connection, НЕМАЄ ЗВ'ЯЗКУ in the lost connection grey replaces the date.
- **Weather**: icon on the left, temperature on the right of the top line. Bottom, current conditions or the next precipitation with its hour, for example СНІГ 21:00.
- **Power**: top, time of the change in violet. Bottom, ВИМКНУТЬ or УВІМКНУТЬ.
- **Event**: top, start time in blue. Bottom, title.
- **Limits**: top, 5Г and the remaining percent. Bottom, 7Д and the remaining percent. At zero, the top line alternates every 3 s with the reset time. Numbers older than an hour use the lost connection grey, low ones included. An unknown number is `--` in the same grey. The Claude icon (decided) sits above 5Г, 12 x 6 cells: a compact redraw of the 16 x 10 original, so the numbers keep their size. It never changes colour; a low limit is shown by the numbers turning from white to orange. The reset time takes the icon's place.

## 6. Notifications

Full-screen colour, same grid and typeface.

- **Alert** (decided): ТРИВОГА alone, on red or yellow.
- **All-clear**: ВІДБІЙ alone, on green, built the same way.
- **Power**: time on top, ВИМКНУТЬ or УВІМКНУТЬ below, on violet.
- **Event**: minutes left on top, for example 15 ХВ, title below, on blue. If 100 minutes or more remain, the start time replaces the minutes.

During an alert, power and event notifications appear inside the frame.

## 7. Alert frame

- Decided: a coloured frame on every slide replaces a separate alert slide.
- One cell thick, on the outer ring, static.
- Red or yellow, following the level.
- Lost connection: grey and dashed, two cells on and two off. A red frame based on old data would mislead, and removing it would look like an all-clear.

## 8. Motion

- Slides change with a hard cut.
- Only precipitation and long titles move.
- No blinking or flashing.

## 9. Night

The whole screen drops to 35% opacity. Alert and all-clear notifications keep full brightness. The frame stays visible on the dimmed clock.

## 10. To check on the real phone

1. ТРИВОГА from 2 to 3 metres: the letters are thinner than in the earlier bold version.
2. Red and yellow frames in daylight, and on the dimmed clock at night.
3. Whether the thin lines between pixels help or distract.

## 11. Adding a new screen

1. Put one main value on the top line, five characters at most.
2. Put one short label on the bottom line, 44 cells at most.
3. Choose a colour other than red and yellow.
4. Check it with the frame on, at night, and with the longest realistic text.
