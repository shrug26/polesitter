# Design decisions

The look follows Formula 1 broadcast graphics: timing tower rows, lower-third panels, slanted edges.
It is an unofficial fan project and uses no F1 logos or marks. It does use the licensed Formula1 typefaces, with approval.

## Why
An earlier version was checked against published lists of AI-generated UI tells (rows of identical rounded boxes,
one radius and one shadow everywhere, big stat numbers over tiny labels, pill badges, generic type, glow) and the
first two drafts still read as generic. This version takes its vocabulary from one specific source instead.

## Tokens
- Ground `#15151e`, panel `#1f1f2a`, raised panel `#2b2b38`, rules `#383846`, secondary text `#9a9aa6`, white.
- One brand accent: red `#e10600`, used for the primary button, the sector tag, the current row and the low-time bar.
- Sector colors are only for results, as on a timing screen: purple `#b138dd`, green `#00d95f`, yellow `#ffd800`.
  Red doubles as the invalid color.
- Type: Archivo (variable). Wide cut (width 125) in caps for the wordmark, circuit name, labels, buttons and the lap time.
  Normal width for questions and answers. Times use a slightly wide cut with tabular figures.
- Shape: one device, a slanted right edge (about 10px) on every panel, row, button and tag. No rounded corners, no shadows,
  no gradients, no glow.

## Rules
- The seven-row sheet is the progress, the results and the summary. Position boxes on the left are white; the current row's box is red.
- Color means a sector result or the one brand accent, nothing else.
- Motion: the car on the track and the timer bar only.
- Copy says what happens. No taglines.

## Look (revamp)
Dark broadcast style: near-black background with a red glow, slanted right edges on tags, buttons and rows, red #e10600 accent. Formula1 Wide for labels, Bold for numerals and questions, Regular for body. Big lap-time readout, numbered sector pins on the circuit, a segmented sector bar, a rarity meter on each result, a 5-step rank ladder on the summary and timing-tower rows for the sheet. Colons use a system font because the display face draws them as dots. Layout: one column on phones, two columns with a sticky circuit panel from 960px.
