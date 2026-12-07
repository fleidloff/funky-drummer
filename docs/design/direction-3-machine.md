# Direction 3: The machine (Kranich Taktgeber TG-16)

Mockup: [direction-3-machine.html](direction-3-machine.html)

## Concept

Funky Drummer is the front panel of the TG-16, an invented 1974 rhythm box from Kranich, an invented maker. It looks like it was built to sit on top of a club organ. The screen is a flat sheet of brushed aluminium with screen-printed labels, incandescent lamp caps, interlocking piano-key switches and a red seven-segment window. Nothing on it is a web widget dressed up. Each control is a part a 1974 engineer could have ordered from a catalogue, so the user knows how to use it at first sight: press a cap, it lights.

## Palette

The two themes are the two finishes the same unit shipped in. Light is bare brushed aluminium with black-filled engraving. Dark is the black-anodised "studio" finish with white-filled engraving. The lamp colours do not change between themes, because a lamp is a lamp.

| Role | Light (aluminium) | Dark (black anodised) |
|---|---|---|
| Room behind the unit | `#8e918b` | `#0e0f10` |
| Panel | `#cfd1cc` | `#1c1d1f` |
| Brushing streak | `#bfc2bc` | `#232528` |
| Panel edge | `#9a9d97` | `#34363a` |
| Engraving ink | `#1b1c1a` | `#ecebe6` |
| Secondary ink | `#44463f` | `#a9a9a2` |
| Screen-printed section band | `#24477a` with `#ffffff` text | `#3a6db0` with `#ffffff` text |
| Cap, unlit (smoked) | `#5a5750` | `#3d3e41` |
| Cap rim | `#1b1c1a` | `#8b8c88` |
| Cap, lit (lamp) | `#ffd25a`, core `#fff1bf` | `#ffcf4d`, core `#fff0c2` |
| Accent pip | `#b3261e` | `#b3261e` |
| Start cap, idle / running | `#2c5a3e` / `#5fd38a` | `#24432f` / `#5fd38a` |
| LED segment lit / ghost | `#ff3b2f` / `#3a0e0a` | `#ff3b2f` / `#2b0b08` |
| LED window | `#160605` | `#0a0303` |
| Piano key / key pressed | `#f1efe8` / `#d9d5c8` | `#2b2c2f` / `#1f2022` |
| Focus ring | `#0b3d91` | `#ffd25a` |

Checked pairs: ink on panel is about 11:1 (light) and 14:1 (dark). Secondary ink on panel is above 6:1 in both. White on the band is above 5:1 in both. Lit cap against unlit cap is above 4:1, so the on/off state passes the 3:1 rule for non-text state without colour help. The accent pip on a lit cap is about 4.6:1.

## Typography

Barlow Condensed (Google Fonts), weights 600 and 700, uppercase, tracked +0.12 to +0.24 em, for every engraved label. It is a monoline narrow face, close to the pantograph lettering an engraving shop cut into panels, and it keeps 16 step labels on one line. Barlow 500 for the few lowercase lines (preset sub-labels). Labels get a 1 px offset highlight (light) or shadow (dark), the way paint-filled engraving catches light; that is the only effect on text.

Numbers in the tempo and bar windows are not a font. They are drawn as seven-segment SVG rectangles, skewed 6°, with the unlit segments still faintly visible, because real LED digits show their dead segments.

## Layout

Desktop (max 1120 px, the unit is centred on the room colour, four screw heads in the corners):

1. Head strip. Left: maker line "KRANICH · TAKTGEBER", the title "Funky Drummer" large, and a boxed model plate "TG-16 · 3 VOICES · 16 STEPS". Right: two LED windows (TEMPO 3 digits, BAR 2 digits) and a row of eight phrase lamps. A 2 px ink rule closes the strip.
2. Deck. Left column (220 px): the big START/STOP cap, then FILL and COPY LINK as two square white caps. Right: the step matrix, 3 rows × 16 caps, with a voice label column on the left.
3. Lower deck, three columns: RHYTHM SELECT (six interlocking piano keys, 3 × 2), FEEL (four slide faders: tempo, intensity, swing, ghost notes), FILL EVERY (three interlocking keys: off, 4 bars, 8 bars).
4. Rating plate: serial number, mains voltage, the keyboard hints.

Phone (375 px): the unit fills the width, screws and outer border go away. The LED windows sit in one row under the title. START/STOP is a tall cap (140 px) next to a stack of FILL and COPY LINK, so play is the largest target under the thumb. The matrix splits into two blocks of 8 steps (beats 1-2, then beats 3-4), each with its own voice labels, so every cap stays about 34 px square. The lower deck stacks into one column.

## The matrix, playhead and controls

Step caps are square push-caps with a 2 px dark rim. Off: smoked grey, no lamp. On: lamp yellow with a lighter square core, like a bulb behind a frosted lens. Accent: lit, plus a red triangular pip in the top-right corner. A tap cycles off → on → accent → off. State is shown by fill and by shape (the pip), never by hue alone.

Beats 1-4 are grouped by a 2 px screen-printed bracket over each block of four, with the beat number at the left end. Step numbers 1-16 are engraved under the bottom row.

The playhead is a row of 16 small red pilot LEDs above the matrix, one per step. The current step's lamp is lit, and its step number below the matrix turns into a solid ink box. The caps themselves do not flash, so the pattern stays readable while it plays.

Phrase lamps: eight small LEDs, one per bar of an 8-bar phrase. The lamp of the current bar is lit. When fill frequency is "8 bars", the eighth lamp carries an ink ring to show where the fill will land.

START/STOP: a large green latching cap with a triangle (idle) or square (running) symbol. When running it turns bright green and sits 2 px lower, as a latched switch does.

FILL: a white momentary cap; on press it lights lamp-yellow for 600 ms. COPY LINK: the same white cap. Both carry their key hint printed under the label.

Presets and fill frequency are banks of interlocking piano keys, the 1970s "rhythm select" switch: pressing one releases the others. The pressed key sits lower, shows a short ink dash and a lamp-yellow line on its lower lip. Preset names are invented places and times (Stockroom, Tin Roof, Side Door, Late Shift, Pawnshop, Bus Depot), each with tempo and feel in small type.

Faders are horizontal slide pots: a black slot, a printed 10-step tick scale under it, and a pale cap with a centre line. The value is printed at the right in engraved type.

## Motion and reduced motion

Motion is mechanical, not smooth. The playhead jumps from lamp to lamp on each sixteenth note with no fade, because an LED has no fade. Caps and keys move 2 px down when pressed, with a 60 ms linear transition. The FILL cap stays lit for 600 ms.

With `prefers-reduced-motion: reduce`, the press transitions are off; caps change state at once. The playhead keeps stepping, because it is information about where the groove is, not decoration, and it never moves across the screen, only switches lamps. In the app, add a setting to freeze the playhead lamp row for users who find any blinking a problem; the bar counter still updates once per bar.

## Accessibility

- Every step cap is a native `<button>` with a label like "Snare, beat 2, step 5: accent". The label changes with the state.
- Presets and fill frequency are native radio groups inside a `<fieldset>` with a `<legend>`; arrow keys move between keys.
- Faders are native `<input type="range">` with `<label>` and `<output>`; tempo and swing set `aria-valuetext` ("96 BPM", "57 percent").
- START/STOP uses `aria-pressed` and `aria-keyshortcuts="Space"`; FILL uses `aria-keyshortcuts="F"`. The global Space and F handlers ignore events from focused buttons and inputs, so Space still presses the focused control.
- The LED windows and lamps are `aria-hidden`. One visually hidden `role="status"` line reports start, stop, phrase start, fill queued and link copied, so screen readers are not flooded every sixteenth note.
- Focus: a 3 px solid ring, dark blue `#0b3d91` on aluminium and lamp yellow `#ffd25a` on black, offset 3 px; inside piano keys it is inset so it stays visible inside the bank.
- Touch targets: step caps are at least 32 px on a 375 px phone (above the 24 px AA minimum); all other controls are 44 px or more.

## Why this direction fits

The product plays a groove from a time when the drum machine on top of the organ was the drummer's rival, so a front panel from that time is the most honest frame for it. A step sequencer already is a row of lamps that you press; drawing it as real lamps makes the playhead, the accents and the 4 × 4 grouping clear without any explanation. The interlocking keys make "one preset at a time" and "one fill setting at a time" something the hand understands, and the two finishes give light and dark theme a reason to exist instead of an inverted palette.
