# Direction 5: Score

Mockup: [direction-5-score.html](direction-5-score.html)

## Concept

The app is one printed drum part: a single bar of 4/4 between repeat signs, engraved in black on white, with the groove written in real percussion notation. Everything the user changes is marked over that print in blue ballpoint, the way a session drummer writes accents, fills and reminders on the chart the arranger handed them. The playhead is that pen following along, and the endless loop is the repeat sign the chart already has.

## Palette

The paper is plain white, not cream. This is a modern engraved part, not an antique. Blue ballpoint is the only colour, and it means one thing: "a human touched this", for example a playhead, an accent, the selected option, focus or a note in the margin.

| Role | Light | Dark | Contrast on paper |
|---|---|---|---|
| Paper (background) | `#FFFFFF` | `#121212` | — |
| Ink (text, noteheads, play button) | `#141414` | `#ECECEC` | 18.1 : 1 / 15.6 : 1 |
| Ink 2 (counts, labels, secondary text) | `#575757` | `#A8A8A8` | 7.2 : 1 / 7.9 : 1 |
| Rule (staff lines, rests, unfilled tally) | `#8A8A8A` | `#7A7A7A` | 3.4 : 1 / 4.4 : 1 (non-text, AA needs 3 : 1) |
| Pen (accents, playhead, focus, marginalia) | `#2231C4` | `#9AA8FF` | 9.1 : 1 / 8.4 : 1 |
| Pen wash (playhead column fill) | `#2231C4` at 8 % | `#9AA8FF` at 13 % | decorative only |

In dark mode the print is reversed, like an engraving plate held up to a lightbox. The ballpoint gets lighter so that it stays the brightest thing on the page.

## Typography

All three faces are from Google Fonts.

**Bodoni Moda** (variable, optical size 6–96) is the engraving voice. It sets the title at 800 weight with optical size 96, the beat numbers, the time signature, the preset names and the dynamics `pp … ff` in bold italic. Bodoni-style faces set the title pages of 19th-century music publishers, so the reference fits.

**Atkinson Hyperlegible** (400/700) carries all the small working text: control labels, counts (`e + a`), bar counter, key hints and the notation key. It was drawn for low-vision readers and stays clear at 13 px on a phone, where Bodoni hairlines break up.

**Nothing You Could Do** is the ballpoint hand. It is used only for marginalia: the note under the score, the selected preset number, "fill" over the bar and "copied." after sharing. It never carries the only copy of something the user must read. Each of these texts also exists as a live region or an accessible label.

Sizes (desktop / phone): title 112 / 52 px, Play 38 px, values 34 px, preset names 22 px, body 17 px, labels 13 px uppercase with 0.12 em tracking.

## Layout

### Desktop (from 721 px, content max 1180 px)

The title block works like the first page of a printed part. There is a small boxed "DRUM SET" part label, the huge two-line title, a one-line italic subtitle, and on the right the current groove and its tempo marking (`♩ = 96, sixteenths swung 58%`). A 1.5 px rule closes it.

The transport row comes next. It holds a solid ink Play block (220 × 84 px), then "Fill" with a hand-drawn pen loop around it, then the bar counter, and on the far right "Copy link to this chart" as an underlined text button.

The score takes the full width. A 76 px lead holds the percussion clef, `4/4` and the start repeat. Sixteen equal step columns follow and end in the end repeat. The note in the margin sits under the score on the right.

Below a second rule there are two columns. "Directions" (the controls, in a 2 × 2 grid with "Fill every" spanning both) takes 1.6 parts. "Contents" (the presets) takes 1 part. A notation key and the keyboard shortcuts close the page.

### Phone (375 px)

The single bar breaks into two systems of eight steps, like a part copied onto a narrow page. Beats 1–2 sit on the first system and beats 3–4 on the second, and each system repeats the clef. Each step column is then about 35 px wide and each lane 48 px high. Play becomes a full-width block 76 px high. Fill, the counter and Share wrap under it. Directions and Contents stack into one column.

## The score (step matrix)

Each lane sits where a drummer reads it. The hi-hat is an `×` head above the staff, the snare a filled head in the third space and the kick a filled head in the first space. Every cell is a 48 px high button. Its notehead sits at the lane's staff position, so the button area and the printed note share space without exactly centring.

| State | Look |
|---|---|
| Rest | 5 px grey dot. On hover, an empty notehead outline previews the note. |
| Note | Filled oval head rotated −22°, or a 2.5 px `×` for the hi-hat. |
| Accent | The note plus a hand-drawn pen `>`. It sits above the note (below it for the kick) and each one is tilted a few degrees differently, so it looks written and not stamped. |
| Ghost (snare only) | Head at 78 % size inside Bodoni parentheses `( )`. |

Click or Enter cycles through the states: rest → note → accent → (ghost) → rest.

Above the staff, the count row reads `1 e + a 2 e + a …`, with beat numbers in Bodoni bold. Under it, double sixteenth beams join each beat's four steps, and short stems hang from them. This is how beats 1–4 are grouped: by notation, not by boxes or extra gaps.

The playhead is the pen. The current column gets an 8 % pen wash and a 1.5 px pen line through all three lanes, its count turns blue, and its notes turn blue and swell to 118 %. When the next bar holds a fill, a pen bracket marked "fill" appears over the whole bar.

## Controls

**Play / Stop** is a solid ink block with a triangle that turns into a square. Its word changes to "Stop", and it shows a small `space` hint.

**Fill** is the word in bold Bodoni italic inside a ballpoint loop. When a fill is queued, the text turns blue, the loop draws wider, and `aria-pressed` becomes true. The `F` key does the same thing.

**Bar counter** works like a rehearsal mark. A boxed letter names the 8-bar phrase (A, B, C …), then comes "Bar 4 of 8", then eight tally strokes. Bars already played are struck in pen. Bars that will get an automatic fill are drawn dotted.

**Tempo** reads `♩ = 96` in large Bodoni. Each slider is a single ink line with a notehead as the thumb (24 × 17 px, rotated like the score heads). The tempo range is 60–140.

**Intensity** is a row of dynamic markings `pp p mp mf f ff`, six radio buttons. The selected one is underlined with a pen scrawl. Screen readers hear "mezzo forte", not "m f".

**Swing** (50–75 %, "straight" to "lazy") and **Ghost notes** (0–100 %, "none" to "busy") use the same notehead slider and a large value.

**Fill every** has three radios, `off`, `4 bars` and `8 bars`, with the same pen underline.

**Contents** lists the presets as a table of contents: number, title, dotted leader, tempo. The selected entry is set in bold italic, and its number is rewritten in pen. The mockup's presets (Elbow Grease, Dry Cleaners, Late Bus, Broken Hinge, Slow Simmer, Ninth Floor) are invented names and do not refer to any real recording.

**Share** builds a URL with the preset, tempo, swing, ghost amount, intensity, fill rate and all three lane patterns (`hh=a.1.1.1.…`). It copies the URL and writes "copied." in pen. If the clipboard is blocked, it puts the URL in the address bar and says so.

## Motion

The playhead jumps from step to step with no tween, the way a sequencer actually moves. Its timing follows the swing value: even sixteenths get `2 × swing` of a step pair and odd ones the rest. Notes under the playhead swell for one step. The fill bracket fades in over 150 ms. Nothing else moves, and nothing loops on its own while playback is stopped.

### Reduced motion

With `prefers-reduced-motion: reduce`, the playhead marks only the current beat. It moves 4 times per bar instead of 16, which at 140 BPM is 2.3 changes a second instead of 9. Notes do not swell, and the fill bracket appears with no fade. The bar counter and tally still update, so the position stays readable without any flicker.

## Accessibility

The step matrix is one group with a roving tabindex, so the matrix is a single Tab stop. Arrow keys move between lanes and steps, Home and End jump to the ends of a lane, and Enter or Space change the note. Each cell's label says its lane, position and state: "Snare, beat 2, and: ghost note".

Space toggles playback when focus is not on a control. F queues a fill anywhere except in text fields. Both shortcuts are printed in the key at the bottom, and `aria-keyshortcuts` is set on Fill.

Focus is a 3 px pen outline on everything. On the score cells it is drawn inside the cell, so neighbouring columns do not hide it. On radio groups it moves to the visible label.

Hit areas are at least 44 × 48 px on desktop. On the phone, score cells are 35 × 48 px, which passes WCAG 2.2 AA target size (24 px) but not the AAA 44 px goal. That is the cost of keeping all eight steps of a system on one line.

Information never relies on colour alone. An accent has its `>` shape, a ghost note has its parentheses, the playhead has its line, a queued fill has its pressed state and the "fill" word, and a future fill bar has a dotted tally stroke.

The share result goes to a polite live region. The bar counter is not live, because one announcement every 2.5 seconds would drown out everything else. Dynamic markings and the tempo glyph carry readable text alternatives.

## Why this direction fits

The app is about one specific craft: a drummer playing a tight, written groove, and then bending it by feel. Notation is the literal record of that craft. It already has a native sign for every control the product needs: repeat signs for "endless", dynamics for intensity, parentheses for ghost notes, `>` for accents, rehearsal letters for phrases and a metronome mark for tempo. So the interface does not invent icons. It reuses a 300-year-old visual language that drummers already read. The single blue pen gives the humanizing part (swing, ghosts, fills, the user's own edits) a visible hand, set against the cold precision of the print, and that contrast is what the product does to sound. This direction also gives a non-reader the most help: the notation key and the count row teach drum notation by the time they have used it twice.
