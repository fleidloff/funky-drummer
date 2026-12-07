# Future ideas

## MIDI clock sync with external gear (Boss RC-202)

Goal: the drummer and the RC-202 loop station play in the same tempo and start together.

- Use the Web MIDI API. The RC-202 connects over USB as a MIDI device.
- Two modes:
  - **Follow:** the app receives MIDI clock (24 pulses per quarter note) and Start/Stop/Continue messages from the RC-202. Tempo comes from the clock, bar 1 begins on Start.
  - **Lead:** the app sends clock and Start/Stop. The RC-202 follows when its sync setting is external MIDI.
- Smooth the incoming clock. Raw pulses jitter, and a jumpy tempo breaks the groove.
- Web MIDI is not available in Safari. Hide the feature there.
- Open question: does the RC-202 send Start when a loop starts or only on its own play button? Test with the device.

## Tap tempo

Tap a button (or a key, e.g. T) in time to set the tempo.

- Average the last 4 taps. Reset after about 2 seconds without a tap.
- Ignore taps outside the tempo range.
- While playing, the new tempo starts at the next bar.

## Open question: do we need a separate stop button?

Now one button plays and stops (Space does the same).

- For: a fixed stop button is easier to hit on stage, and some users expect it.
- Against: one more control, and the app should stay uncluttered.
- Related: should stop end at once or at the end of the bar (a real drummer finishes the bar)? Maybe a last hit on beat 1 after stop.

## Optional keys and bass

A bass line and a keys part (clavinet / organ stabs, JB-style guitar chops) that lock to the drum groove. Each part on/off and with its own volume.

- The bass follows the kick (shared accents), the keys follow the hihat 16ths and leave space on the backbeat.
- New input needed: key and a simple chord or one-chord vamp. Funk often stays on one chord (E9), so a single chord is a good start.
- Same automatic approach as the drums: the user sets the basic idea, the player adds variation, ghost notes (dead notes on bass) and fills.
- Risk: synthesized bass and keys that sound real is harder than drums. Samples may be needed.
- Risk: more controls, more clutter. Keep drums the main view; bass and keys in a small collapsible panel.
- With the RC-202 the user may loop their own bass or keys. Then the app parts must be easy to switch off.
