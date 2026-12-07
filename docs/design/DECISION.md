# Design decision

Base: **Direction 1, studio** (`direction-1-studio.md` / `.html`). This is the user's choice. It replaces the team lead's first pick (direction 3, machine).

## Rules for the studio look
- The matrix is the main element. On a 375px phone it stays above the fold.
- The VU meter, tape reels and tape shelf are secondary. They must not compete with the matrix. Simplify them, make them smaller or drop them when they hurt clarity or the phone layout. On a phone, presets become a compact row or select, not a large shelf.
- Cell states (off, hit, accent / open hat) must be clear at a glance in light and dark.
- Keep studio's strengths: walnut frame, cream enamel panel, key caps with lamp windows, marker-on-masking-tape labels, warm palette.

## Borrowed elements (keep if they fit the studio look)
1. From **stage**: the title gives a small pulse on each kick. No motion when `prefers-reduced-motion: reduce` is set.
2. From **stage**: a status line near the bar counter: "Next fill in bar N" / "Fill queued".
3. From **score**: ghost notes the drummer adds on his own show as small "(•)" marks on the snare row while it plays.

## Why the other directions were not chosen
- **Machine** was the team lead's first pick for clarity. The user prefers the warmth of studio. The clarity rules above take over machine's strengths.
- **Poster**: the ink gradient makes on/accent harder to see, and the giant title pushes the matrix below the fold.
- **Stage**: reads as a generic black-and-white layout in light mode. The title overlaps side text at 1280px.
- **Score**: notation is harder to edit than a grid, and harder to make accessible and fit on a phone.

## Adjustments
- Preset names are original. Use the studio names (Back Stairs, Hot Comb, Lino Floor, Payday, Third Shift, Sticky Fader), 6 presets.
- Fonts: Google Fonts through `next/font` (self-hosted at build time, works with static export).
