# Pigmento design system

Approved 2026-12-24. Tokens are defined once, in `app/globals.css` under `@theme`; this file says how to use them.

## The idea

Pigmento answers one question: do we already have this icon? The whole app is one page that goes from many to one to a comparison.

1. **Narrow down.** Every image in the project is on the left. Typing a name or giving a picture dims the rest and brings the matches forward.
2. **Pick.** Choosing one shows its copies, other sizes and styles, look-alikes and similar names, and where the code uses it.
3. **Compare.** The two icons are printed on top of each other in two inks. What they share turns dark; what differs stays in colour.

It has to be usable before it is clever. Anything that slows down finding or picking an icon goes, however nice it looks.

## Icons and pictures

An icon is one simple symbol. A picture is everything else: illustrations, photos, screenshots, banners and backgrounds. They are different questions, so they never mix.

- Two tabs above the wall. Search, filters, counts and look-alikes stay inside the one that is open. Pasting an image opens the tab it belongs to.
- Icons are compared by shape and laid over each other. Pictures are compared as whole images, so a resized, cropped or recoloured copy is still found, and shown side by side with their dimensions and file size.
- Say "icon" on one tab and "picture" on the other. Say "image" only when it means both.
- `lib/match/kind.ts` decides. File size alone can't: a one-shape icon is often saved at 512px, and a detailed drawing at 72px. It will be wrong at the edges, mostly for large logos, so a search always says how many matches the other tab has.

## Colour

- White paper, soft warm greys and near-black ink. The colour on screen comes from the project's own icons.
- `yours` (orange) and `theirs` (blue) appear only in the icon overlay and in the dots that label it.
- `accent` is ink. Use it for the chosen tile, the main button, a filter that is on, and focus.
- The certain verdicts ("already has it", "very like it") sit on ink. The unsure ones ("may have it") sit on `sunken-2`. "No clear match" has no band.
- `ok`, `warn` and `danger` are for indexing, merges and errors. Pair them with words, never colour alone.
- White or very light icons are shown on an ink square, on the wall, on tiles and in the panel.
- Light mode only for now.

## Type

Familjen Grotesk for everything, 500 by default and 700 for headings, counts and buttons. System monospace for paths and line numbers. Sizes run from `text-2xs` (12px) to `text-hero` (72px); body is 15px. `text-hero` is only for the question itself, and `text-count` only for the number at the end of tidying up.

## Shape and depth

Square corners. One-pixel `border` lines between regions. Chosen and focused things get a two-pixel ink edge inside their box, so nothing moves. Only menus and dialogs cast a shadow.

## The wall

- One canvas draws every image, so 10,000 stay smooth. Order comes from the index: coloured icons by hue, then the rest by shape, so neighbours look alike.
- Pointing at an icon enlarges it where it is. Neighbours move aside by less than half a cell, so the icon under the pointer never changes. The name, folder and number of uses appear on the line below, never over the icons.
- Up to 160 matches open as tiles that fly from their place on the wall. More than that stay lit on the wall.

## Paths

- The path under a file's name is the one `Enter` copies: the way the code writes it. If that differs from where the file is, the file's own path comes further down with its own link.
- A new file gets one suggested place, with the reason in one line ("6 of the 10 nearest SVG files without colour are in this folder"). If the neighbours don't agree, say nothing.
- "Copied" appears only on the control whose path was copied.

## Tidying up copies

A round over the whole page, one set at a time. The user decides, their agent changes the code, Pigmento reads it again.

- One question per screen: "Which one stays?" The best guess is already chosen, so `Enter` is enough. The panel shows every line that will change, before the decision.
- "Pick the best" settles all likely sets at once and goes to the hand-over, where one click takes it back. It never touches sets that may be separate on purpose.
- Sets that are probably separate on purpose come last, ask "Separate on purpose?", and have nothing chosen.
- Keeping one folds the others into it. Leaving them apart moves them apart. A key pressed during a move finishes the move and counts.
- The hand-over has two steps, copy and check, and only the next one is ink. After a check, what doesn't match comes first.
- The ending closes the gaps on the wall and counts what is gone. The count comes from reading the code again, never from what was planned.
- No points, streaks or praise. The smaller wall is the reward.

## Motion

Everything runs at 60fps or better: only transform, opacity and canvas drawing move. Entrances take 160 to 420ms on `ease-out-expo`, exits 120ms. There are no delays before something responds. With reduced motion on, things appear in place.

## Words

Plain and short. Say what was found and what to do next: "n8n may have it. This one comes closest. Check it before you add yours." Say "no reference found", never "unused": the code could load a file some other way. A project name longer than 18 characters becomes "the project" in sentences.

## Keyboard

| Key | Does |
|---|---|
| Any letter, `⌘K` | Goes to the search field |
| Arrows | Move between icons or tiles |
| `Enter` | Opens an icon on the wall, copies the path of a chosen one, or the suggested place for a new one |
| `Esc` | Goes back one step |
| `S`, `⌫` | While tidying up: leaves a set separate, takes the last choice back |
| `⌘V` | Checks the picture or SVG code on the clipboard |

Text meets WCAG AA (4.5:1). Every control has a visible focus edge and a name. Results are announced through a status line.

## Sizes

| Window | Layout |
|---|---|
| 1241px and up | 64px bar, 400px panel |
| 1001px | 360px panel |
| 641px | The search field takes a second row, 340px panel |
| Phones | Bar, wall and panel stacked; the panel takes at most 52% of the height |

Below 780px and 560px of height the overlay shrinks, so Copy path stays in view.
