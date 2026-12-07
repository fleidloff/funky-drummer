# Direction 4: Stage

## Concept

The screen is the stage at a late-60s soul revue, seen from the third row: black floor, one follow-spot, white gaffer tape marking where the band stands. The play button is the follow-spot itself, a hard-edged disc that tightens its iris on every downbeat. The title is lit like a marquee that cannot keep still: its letters widen on each kick and lean on each snare, so the name dances to whatever groove is playing.

## Palette

One hot colour only. Every other colour is the floor, the tape, or the dust. No gradients and no glows: a follow-spot through a gel throws a hard edge, not a soft halo.

| Role | Dark (default stage) | Light (house lights up) |
|---|---|---|
| Background, the floor | `#0A0A0A` | `#FFFFFF` |
| Text and "on" cells, the tape | `#F2F2F2` | `#0A0A0A` |
| Secondary text | `#9A9A9A` (7.0:1) | `#5C5C5C` (6.7:1) |
| Lines, empty cell borders | `#6B6B6B` (3.7:1) | `#8A8A8A` (3.4:1) |
| Spotlight | `#FF2D7A` (5.6:1 on floor) | `#C2004B` (6.2:1 on white) |
| Text on spotlight | `#0A0A0A` | `#FFFFFF` |
| Setlist card | `#141414` | `#F0F0F0` |
| Playhead spill | spotlight at 22 % | spotlight at 14 % |

The dark theme is the show. The light theme is the soundcheck at four in the afternoon: house lights on, same tape, same spot, the pink darkened so it still passes on white.

## Typography

One family: Anybody (Google Fonts, variable `wdth` 50–150, `wght` 300–900). The width axis is the reason for the pick. The title sits at width 100 and jumps to 150 on a kick, so the motion is the letterform itself stretching, not a scale transform on a box. Numbers (BPM, bar count, slider values) use width 60, weight 900, tabular figures, so they read like a stage clock. Labels use width 88, weight 500–700. Section headings are 13 px uppercase with wide tracking, in the secondary colour.

The "D" of DRUMMER is the only letter in the spotlight colour. It marks where the drummer stands.

## Layout

### Desktop (≥ 761 px)

A two-column grid, max 1240 px. The title spans both columns, 156 px tall at full width, in two lines. Below it, the main column holds the transport rig, then the step floor, then the Feel controls. The right column (260 px) holds the setlist, a card with a thick tape strip on top, turned −1.2° as if someone taped it to the floor before the show.

The transport rig is one row: the follow-spot play button (168 px disc plus a ring 14 px outside it), the bar counter in the middle, and the Fill and Share buttons on the right.

### Phone (375 px)

One column, 16 px side padding. The order is: title (64 px, two lines), play disc (128 px) with the bar counter beside it, then Fill and Share in one row at full width. Then the step floor, the setlist as a horizontal row of chips that scrolls and snaps, and the Feel controls in two columns, with Tempo and Automatic fill at full width.

The 16 steps do not fit in one row at 375 px with usable touch targets. The floor splits into two blocks: beats ONE–TWO, then THREE–FOUR below, each with all three instruments. Cells are about 31 × 40 px.

## The step floor

Each instrument row is a row of tape marks. An empty step is an outlined square (2 px border in the line colour). An active step is a solid tape square in the text colour. An accent adds a small diamond cut out of the tape, in the background colour. Clicking cycles off → on → accent → off.

Above the cells a count row spells out the count as a drummer counts it: ONE e & a, TWO e & a… The quarter-note words get an underline. ONE gets the spotlight colour, because in this music everything lands on the one. Beats are grouped by a small extra gap between groups of four, and a bigger gap between the two halves.

The playhead is the follow-spot sweeping the floor. The current column gets a spotlight border and a faint spill behind empty cells. An active cell under the playhead turns fully spotlight-coloured, so you see the hit happen. The count word above the column is filled with the spotlight. The playhead jumps from step to step with no easing, like a light cue, not a tween.

## Controls

The play button is the spotlight disc while the groove runs (a square stop glyph, "STOP", "SPACE"). When stopped, the disc goes dark: a 4 px ring in the text colour, a triangle, and a dashed outer ring, like a spot that is set but not lit.

Fill is a heavy solid block in the text colour, with a wide "FILL" and the key `F` at its right edge. On press it flashes spotlight colour for 400 ms. Share is a quiet outlined button that reads "Copy share link" and then "Link copied".

The bar counter reads "Bar 3 of 8" in tall narrow numerals. Below it, eight short tape strips show the phrase: played bars are solid tape, the current bar is spotlight, and bars that will get a fill have a dashed spotlight outline. One line of small text names the next fill, the tempo and the preset.

Sliders are a thin track with a tall rectangular spotlight thumb, like a fader cap seen from above. The value sits to the right of the label in large narrow numerals with its unit small. Each slider has a one-line hint in plain words ("How hard the sticks land", "50 is straight", "Quiet snare between hits"). Fill frequency is a three-part segmented control: Off, Every 4, Every 8.

Presets are a setlist, numbered, with the tempo beside each name: Hip Pocket, Pressed Suit, Ghost Ladder, Third Encore, Sideman Strut, Hot Comb, Last Bus Home. The current song is in the spotlight colour with a ▶ in place of its number.

## Motion

On a kick step the title letters widen from `wdth` 100 to 150 in 70 ms. On a snare step odd letters lean back and lift, even letters lean forward. On step 1 of each bar the ring around the play disc opens out by 12 px and snaps back. The playhead moves in hard steps. Fill flashes the button. Nothing else moves: no hover animations, no page transitions, no parallax.

### Reduced motion

With `prefers-reduced-motion: reduce`, the title stays still, the ring stays still and all transitions are off. The playhead still steps and the bar counter still counts, because they carry information. They change colour only, with no movement.

## Accessibility

All text pairs pass WCAG AA (ratios in the palette table). Empty cell borders and slider tracks pass the 3:1 non-text rule. Focus is a 3 px spotlight outline with a 3 px offset; on spotlight-filled elements (play disc, lit cells) the outline switches to the text colour. Every cell is a real `<button>` with `aria-pressed` and a label like "Snare, beat 2 step 1, accent". The count row is `aria-hidden`, since the labels already carry the position. The play button switches its accessible name between Play and Stop. Fill carries `aria-keyshortcuts="F"`. Space toggles play only when focus is not on another button or input, so it never steals a click. Accent is shown by shape (the diamond), not only by colour. The playhead does not announce itself; the bar counter should go into a polite live region that updates once per bar, not per step. Touch targets are at least 31 × 40 px on the phone.

## Why this fits

The product plays one groove that never ends and never quite repeats, and the only big decision a user makes mid-groove is when to throw a fill. A revue stage has the same shape: one band locked in, one spotlight, and a single moment when the drummer gets the light. Putting the spot on the play button, letting the title move only when the drums hit, and spelling the count the way a drummer counts it, makes the page about one thing, the groove, and keeps every other part dark until it is needed.
