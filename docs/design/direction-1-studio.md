# Direction 1: basement studio

Mockup: [direction-1-studio.html](direction-1-studio.html)

## Concept

The screen is one piece of 1970 gear, a cream-enamelled rhythm unit screwed into a walnut frame, sitting on a basement desk next to a tape deck. Every control is a physical part you would find on that desk: latching piano keys for transport, slide faders for the feel, tape boxes on a shelf for presets, masking tape with marker for the labels. Nothing glows and nothing floats; things press down, lamps light, reels turn.

## Palette

Light is the desk with the basement window open. Dark is the same desk at 2 a.m. with only the meter bulb and the step lamps on. The masking tape keeps its colour in both, because tape does not change when you turn the lights off.

| Role | Light | Dark |
|---|---|---|
| Walnut frame | `#5A3A22` | `#3B2413` |
| Walnut deep / grain line | `#3B2413` / `#6E4A2C` | `#1E120A` / `#4A2E19` |
| Faceplate enamel | `#EAE0C8` | `#2A1F17` |
| Faceplate band (beats 2 and 4) | `#DED2B5` | `#33261C` |
| Engraving (primary text) | `#2B1D12` | `#E9DCC0` |
| Engraving, secondary | `#5C4632` | `#BFAE8C` |
| Masking tape | `#E6D49E` | `#CDBB86` |
| Marker ink on tape | `#1F2A44` | `#1F2A44` |
| Key cap | `#F6EFDC` | `#3A2C21` |
| Key cap edge (hard ledge) | `#9C8B6C` | `#120B06` |
| Key cap border | `#2B1D12` | `#8C7A62` |
| Step lamp, on | `#A84E0A` | `#F0A23B` |
| Step lamp, accent | `#A3241B` | `#FF7A5C` |
| Step lamp, off (outline) | `#CDBFA0` | `#4A3A2C` |
| Playhead tally lamp | `#A3241B` | `#FF7A5C` |
| VU face | `#F3E6B8` | `#D9C98E` |
| Focus ring | `#1F4FA0` | `#F2C14E` |

Measured contrast: engraving on faceplate is about 13:1 light and 11:1 dark. Secondary engraving is 6.6:1 and 7:1. Marker on tape is above 7:1 in both themes. The on-lamp against the faceplate band is 3.4:1 light and 7.5:1 dark, which clears the 3:1 rule for non-text parts. The focus blue is 6:1 on the light faceplate; the focus yellow is above 9:1 on the dark one.

## Typography

Three Google Fonts, each tied to one material on the desk.

Michroma is the engraving: wide, uppercase, letter-spaced 0.14em, 10 to 12px. It is the closest free match to the squared lettering that was stamped into console faceplates. It is used only for short labels (TEMPO, FILL EVERY, beat numbers), never for sentences.

Covered By Your Grace is the felt marker on masking tape: the title, the row names KICK / SNARE / HAT, the take numbers on tape spines, and status notes ("Fill at the end of this bar."). It is the hand of the person who owns the gear.

Courier Prime is the typewriter on tape-box labels and on the readouts: preset names, "96 BPM", the share key. Bold 700 for numbers so they read at a glance.

System fallbacks: Eurostile or Arial Narrow, Courier New, Marker Felt.

## Layout

### Desktop (from 761px, max 1120px)

The console is one plate inside a 10px walnut frame with four slotted screws. Four horizontal sections are separated by 1.5px engraved rules.

The meter bridge is on top: the title on a torn tape strip at the left, with the serial plate line under it ("Rhythm unit · 3 voices · 16 steps · ser. 0412"). In the middle are two tape reels and the bar counter. The VU meter is on the right.

The tape shelf comes next: six preset tape boxes seen from the spine, in one row. The loaded box is pulled up 8px and turns to masking-tape colour.

The step matrix takes the full width: a tape-label column, then two blocks of eight steps (beats 1 to 2 and 3 to 4) split by an engraved line. Above each column there is a tally lamp with its count, 1 e + a.

The channel strip is at the bottom: four vertical faders (tempo, intensity, swing, ghost notes) with typed tape readouts, the FILL EVERY interlock bank (Off / 4 bars / 8 bars), and the transport block on the right. In the transport block, PLAY is twice as wide as STOP and FILL, and the share key sits under them.

### Phone (375px)

The frame thins to 5px. The bridge folds: the title takes the full width, and the reels, counter and VU sit in one row under it. The tape shelf scrolls sideways. The matrix folds into two stacked eight-step blocks, like a tape cut and spliced, so each cell stays 44px tall and about 30px wide (more than the 24px minimum target size). The row labels repeat on the second block. The faders turn horizontal, with the label left and the readout right. The transport and share key move to a walnut bar fixed at the bottom edge, under the thumb, with safe-area padding.

## Parts

### Matrix cells

Each cell is a square key cap with a 1.5px dark border and a 4px hard ledge under it, not a soft shadow. A small rectangular lamp window sits near the top of the cap.

Off: the cap stands up and the lamp window is an empty outline.

On: the cap drops 3px onto its ledge and the window fills with amber.

Accent: the cap drops, the window is taller and red, and an engraved ▲ appears under it. Accent is not shown by colour alone: the window shape and the triangle carry it too.

Beats 2 and 4 use the darker band colour on their caps. This splits the 16 steps into four groups, the way two-tone console strips do.

Input: one press turns a cell on, a second press makes it an accent, a third press turns it off. Arrow keys move between cells.

### Playhead

The playhead is a row of 16 tally lamps above the columns. The current one turns red. The caps in the current column brighten to `--cap-now`. It jumps from step to step and never slides, because a sequencer counts and does not glide.

### Bar counter and phrase

The bar counter is a mechanical tape counter: four wheels, black on cream, with the last wheel reversed (cream on black). Under it, eight small lamps fill one by one through the phrase. The last lamp is labelled FILL and lights red on the fill bar. If fill frequency is 4, the row shows four lamps.

### Controls

Faders have a cream cap with an engraved centre line and run in a dark slot. Each value shows on a strip of tape: "96 BPM", "58%". Tempo runs from 60 to 140.

Fill frequency is a row of interlocking push keys. Pressing one releases the others, like the speed selector on a tape deck.

STOP, PLAY and FILL are tall piano keys with a 6px ledge. PLAY latches down and turns amber while running. FILL shows a red ledge while a fill is queued and lets go at the bar line. Each key has its keyboard shortcut engraved small: SPACE, F.

The share key has a dashed border, like a cut-here line: "Copy share link", with "groove in URL" engraved on the right. When pressed, a marker note confirms it.

### Presets

The shelf holds these tape boxes: Back Stairs, Hot Comb, Lino Floor, Payday, Third Shift and Sticky Fader. Each spine has a typed name and a handwritten take number and tempo.

## Motion

The reels turn only while playing. One turn takes 230/BPM seconds, so the reels speed up with the tempo.

The VU needle kicks on kick and snare hits with a short overshoot (280ms, cubic-bezier(.3,1.6,.5,1)). It falls back on empty steps.

Key caps take 60ms to press. Tape boxes take 120ms to slide up.

The playhead and counter change in hard steps, with no easing.

### Reduced motion

When `prefers-reduced-motion: reduce` is set, the reels stand still and the needle stays parked. Caps and tape boxes change state with no transition. The playhead lamp and the bar counter still advance, because they carry information. They already jump, so they cause no movement on screen.

## Accessibility

Every cell is a native `<button>` with `aria-pressed` and a label like "Snare, beat 2 e, accent". The matrix uses one roving tab stop. Arrow keys move inside it, so a keyboard user reaches the controls after one Tab, not 48.

Faders are native `<input type="range">` with visible `<label>` and `<output>`, so screen readers announce the real value. The preset shelf and the fill bank are radio groups inside `<fieldset>`/`<legend>`.

PLAY is a toggle button with `aria-pressed`. Space plays and stops from anywhere except when focus is on a control that uses Space. F queues a fill.

One `role="status"` line announces play, stop, a queued fill, the played fill and a copied link. The counter is not announced on every bar. A text alternative gives "bar 37, bar 5 of 8 in the phrase" on demand.

The focus ring is a 3px solid ring with a 3px offset, in a colour that is in no other part of the palette.

The reels and the VU meter are decorative and `aria-hidden`.

The phone fold keeps every touch target at least 30 × 44px.

## Why this fits

The product makes a 1970 groove, and this direction lets the screen say so before a sound plays. Funk drum takes of that era were cut on tape in rooms like this, and the reels turning with the tempo show the user that the groove is a recording that keeps on running, not a loop on a clock. The materials also do UI work: latching keys show on/off state better than toggles do, tape labels show which parts the user owns and can change, and engraved labels show the fixed parts of the machine. The plate, the tape and the lamps are the system: no extra colour or decoration is needed.
