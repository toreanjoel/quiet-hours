# quiet hours — design spec

## Concept

The time is spelled in lowercase words, lit inside a circle-shaped block of letters. All letters are always visible but dim, and only the words for the current time glow. There's no "it is", no "o'clock" and no am/pm. Words always read left to right, top to bottom. Four small dots show the exact minute.

## Letter grid (98 letters, 10 rows)

Rows are centered so the block forms a circle. Every row has an odd length, so the columns line up across rows.

```
R1  (7):  u h a l f m r
R2  (9):  y q u a r t e r d
R3  (11): t w e n t y r t e n m
R4  (11): f i v e g p a s t t o
R5  (11): t w e l v e x o n e q
R6  (11): e l e v e n y f o u r
R7  (11): t h r e e u e i g h t
R8  (11): r s e v e n k t e n b
R9  (9):  n i n e p f i v e
R10 (7):  s i x m t w o
```

## Word positions

Positions are given as row, then columns within that row (1-indexed, inclusive).

| Word | Position | | Word | Position |
|---|---|---|---|---|
| half | R1 C2–5 | | twelve | R5 C1–6 |
| quarter | R2 C2–8 | | one | R5 C8–10 |
| twenty | R3 C1–6 | | eleven | R6 C1–6 |
| ten (minutes) | R3 C8–10 | | four | R6 C8–11 |
| five (minutes) | R4 C1–4 | | three | R7 C1–5 |
| past | R4 C6–9 | | eight | R7 C7–11 |
| to | R4 C10–11 | | seven | R8 C2–6 |
| | | | ten (hour) | R8 C8–10 |
| | | | nine | R9 C1–4 |
| | | | five (hour) | R9 C6–9 |
| | | | six | R10 C1–3 |
| | | | two | R10 C5–7 |

"five" and "ten" each appear twice. Minute words are in rows 1–4 and hour words in rows 5–10. No two words that light together touch on the same row.

## Time logic

The face uses 12-hour time and rounds minutes **down** to the nearest 5.

| Minutes | Words | Hour shown |
|---|---|---|
| 0–4 | (hour only) | current |
| 5–9 | five past | current |
| 10–14 | ten past | current |
| 15–19 | quarter past | current |
| 20–24 | twenty past | current |
| 25–29 | twenty five past | current |
| 30–34 | half past | current |
| 35–39 | twenty five to | next |
| 40–44 | twenty to | next |
| 45–49 | quarter to | next |
| 50–54 | ten to | next |
| 55–59 | five to | next |

- Hours 0 and 12 both show "twelve". The hour after twelve is "one".
- **Minute dots:** minutes % 5 dots light, from left to right (e.g. 10:33 shows "half past ten" plus 3 dots).

## Visual style (defaults)

| Element | Value |
|---|---|
| Background | `#000000` |
| Lit letters | `#F5F5F5` white, no glow |
| Unlit letters | same white at 10% opacity |
| Font | Inter, weight 500, lowercase |
| Spacing | square cells, letter about 60% of cell height |
| Change | 400 ms fade (playground only; Watch Face Studio switches instantly) |
| Battery | ring 1.5 thick just inside the edge, drawn clockwise from 12 o'clock for the charge left; small icon and percent at the top centre; all at 60% brightness; `#FF5F56` below 15% |
| Always-on | unlit letters, dots that are off and the battery indicator hidden; lit words at 50%, no glow |
| Alternative theme | "Amber": `#FFB547`, unlit 12%, `#0A0908` background |

Lit and unlit letters are identical in size, weight and position. Only brightness and glow change.

## Showcase images

- Render the face in code (the playground) rather than with an image generator, which scrambles letters.
- Mood: calm, editorial, premium. Use black, white and charcoal, with no blue tints or neon.
- Suggested shots:
  - a hero shot at a 3/4 angle on dark stone
  - a straight-on close-up
  - a 4-time strip (exported by the playground)
  - an on-wrist shot in warm evening light
  - an always-on shot
