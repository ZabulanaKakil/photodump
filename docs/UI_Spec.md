# UI spec

Photo drop is a working screen. The colour theme is Google: a light grey page, white surfaces, blue for the main action, red for remove, yellow for a field that still needs input, and green for Get this feature.

The design search for a generic photo product returned a pink wedding system (Great Vibes, #DB2777). That system is not used. It fights this screen and the plan: system fonts only, one accent, no gradient, venue Wi-Fi that should not wait on a font file.

## Tokens

Use only these. No new colours, fonts, or one-off shadows.

| Token | Value | Use |
| --- | --- | --- |
| `--paper` | `#F8F9FA` | Page background |
| `--ink` | `#202124` | Text and focus |
| `--muted` | `#5F6368` | Secondary text |
| `--line` | `#DADCE0` | Hairline rules |
| `--tile` | `#FFFFFF` | Cards and empty frames |
| `--accent` | `#1A73E8` | Send, change, and the event label |
| `--on-accent` | `#FFFFFF` | Text on the accent |
| `--google-red` | `#EA4335` | Remove |
| `--google-yellow` | `#FBBC05` | Ring on a control that still needs input |
| `--google-green` | `#34A853` | Get this feature |
| `--font` | `"Segoe UI", system-ui, sans-serif` | All text |
| `--space` | `16px` | Page padding |
| `--radius` | `16px` | Inputs, frames, and cards |
| `--radius-button` | `24px` | Buttons |
| `--lip` | `#B5A58C` | Bottom edge of a paper button |
| `--lip-accent` | `#4A1212` | Bottom edge of Send |
| `--shadow-button` | paper face, top highlight, bottom shade, soft drop | Gallery, camera, and secondary buttons |
| `--shadow-accent` | same depth, darker lip, stronger drop | Send only |
| `--shadow-pressed` | inset shade | A button while it is held |

Buttons are physical keys. Each has a short vertical shade on its face, a solid darker lip along the bottom edge, and a drop shadow. Holding a button presses that lip flat. The page background stays flat. No webfonts. No emoji icons. Icons are inline SVG. Photo frames stay flat.

## Type

- Event label: 12px, accent, letter-spacing 0.14em, uppercase.
- Title "Photo drop": 22px, ink, weight 650.
- Count, such as `4 of 10`: 30px, tabular figures, nowrap. This is the working number, not a hero.
- Body and labels: 16px. Inputs are 16px so iOS does not zoom.
- Captions: 13px, muted, tabular figures where the filename has digits.

## Layout

Mobile first, one column, 16px side padding.

- 320px to 479px: full width. Photo grid is 2 columns, 12px gap.
- 480px and up: the column is centered, max-width 480px. Still 2 columns. A laptop uses the same screen and the file picker. There is no second desktop layout.
- The sticky bar is fixed to the bottom of the viewport. The page content's bottom padding is the measured bar height, so the last caption clears it.
- Viewport meta includes `viewport-fit=cover`.

The header mark is a small contact-sheet frame drawn in SVG, not a letter in a square. A double ink rule sits under the header, like the edge of a printed sheet.

The photo grid sits in a film rebate: a tile ground, a 1px ink frame, and ink sprocket holes in the left and right margins. Each photo is mounted on an 8px tile mat inside its own 1px ink frame, with the filename as a caption underneath. That rebate is the part of the screen that belongs to this product. The page background stays flat.

The sticky bar's height is measured and written to `--dock`, so one button does not leave an empty canyon and two buttons do not cover the last caption. Its padding-bottom is `max(16px, env(safe-area-inset-bottom))`. Text selection is ink on paper. The caret is ink.

## Controls

- Name: a visible label "Name", not a placeholder. `autocomplete="given-name"`, `enterkeyhint="done"`, `maxlength="24"`, `autocapitalize="words"`. A reserved line under the field holds the error so the layout does not jump.
- Take photo and Choose from gallery: equal width, ink outline, paper fill, min-height 44px. They are labels with the file control covering the whole control, so a desktop click lands on the picker itself. They are secondary. The filled accent button is only Send.
- Send stays enabled. If the name or the photos are missing, the tap explains why and moves focus to the problem. While sending, the button sets `aria-busy="true"` and is not disabled.
- On each photo, top right: Change and Remove are 44px circles. Change is blue. Remove is red. The tappable area is the circle. `aria-label` includes the photo number.
- Select is a 44px circle at the bottom left of a saved photo.
- Tap the photo to open a large preview dialog. Escape or Close returns focus to that photo.
- Saved photos gain a Select checkbox at the bottom left of the frame. Delete selected appears in the bar only when something is checked. It uses an ink outline, not a second colour.
- Table card is a text button in the footer, 44px tall on a coarse pointer.

Autofill must not turn the name field blue:

```css
input:-webkit-autofill {
  -webkit-text-fill-color: var(--ink);
  box-shadow: inset 0 0 0 40px var(--paper);
}
```

Focus uses a 2px ink outline with 2px offset. Hover darkens a control only under `@media (hover: hover)`. `prefers-reduced-motion: reduce` removes transitions.

## States

- Empty grid: one empty frame and the sentence "No photos yet. Take one or choose some from your gallery."
- Offline: a status line, "You are offline. These photos stay on this phone until you send them."
- Sending: that photo's caption reads "Sending".
- Error: one alert above the grid. The fixed button does not move. Wording is the list in AppFlow.
- Preview dialog: the photo, its filename, and Close.

## Table card

A print sheet: the title, the sentence "Scan to leave up to 10 photos.", the QR, and the URL in type a person can read if the code fails. On screen it sits in the same 480px column. `@media print` hides the app chrome and prints the sheet only.
