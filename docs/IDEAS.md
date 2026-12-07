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
