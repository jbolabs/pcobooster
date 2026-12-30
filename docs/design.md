# Design rules

The test for every screen: someone new knows what it is, what they can press, and what happened after they pressed it, without reading an explanation. When a screen needs one, change the layout.

## One way to draw each thing

- Two things that do the same job look the same. Two things that look the same do the same job.
- A control stays where it was. Put buttons people press repeatedly (‹ ›) where a longer title can’t move them.
- One green button per screen, for the main action. Red and amber are only for real problems within seven days.
- One word per status: “Pending”, “Accepted”, “Declined”.

## Type and icons (web)

Figtree on the web app, the website and in the video. The app has six styles. The live view, the practice stage and chord charts keep their own larger sizes, because people read them from across a room.

| Style         | Size             | For                                       |
| ------------- | ---------------- | ----------------------------------------- |
| `type-page`   | 24, 20 on phones | The name of the page, plan or position    |
| `type-figure` | 16               | A number to read at a glance              |
| `type-title`  | 15               | The name of a card, dialog or section     |
| `text-sm`     | 14               | Rows, buttons and fields                  |
| `text-xs`     | 13               | What supports a row: teams, dates, counts |
| `text-base`   | 16               | Fields and menu links on touch screens    |

Icons come from `@pcobooster/ui/icons`: one set (Hugeicons), one line width at every size, one name per icon. To use a new one, add it there. The set has no piano, so `PianoKeys` is drawn to match.

## Web

| What | Rule | Where it lives |
| --- | --- | --- |
| Card | `Panel`, or `variant="grid"` for a wide table. Never by hand | `ui/panel.tsx` |
| Card inset | 14px from the card’s edge to the first and last thing on a row | `Panel*`, `Item` |
| Between cards | 12px | the page’s `gap-3` |
| Card edge | The panel’s own faint ring. Lines inside are `hairline` | `ui/panel.tsx` |
| Corners | 14px cards, alerts and loading blocks; buttons and tabs are pills | `ui/*` |
| Label over a rounded box | In from the box’s edge by a third of its corner: `label-inset-card` over a card, `label-inset-field` over a field (`Field` does it for you). Page titles stay at the edge | `styles/globals.css`, `Field` |
| Row hover | `row-fill`: a rounded shape 4px inside the row, never square to the card’s edge. The same for press, selection and focus | `Item`, `styles/globals.css` |
| Quiet button | 8px beside the words; `-ml-2` or `-mr-2` lines them up with text | `ui/button-variants.ts` |
| The rest of a long list | `PanelMore`: a full row, “Show all 12 songs”, then “Show less” | `ui/panel.tsx` |
| Out to Planning Center | `OpenInPlanningCenter`, last in the page’s header | `components/` |
| Adding something | A plus, then the word | `Button` with `<Plus />` |

`local/no-hand-made-card`, `local/no-faded-border`, `local/concentric-radius`, and `local/even-corner-inset` check what a linter can.

## iPhone and iPad

Spacing and corners come from `apps/mobile/src/design/metrics.ts`: 16 points from the edge of the screen and of a card, 12 above and below a row, 22-point card corners. Lines are `Hairline`, starting where the row’s text starts and running to the card’s edge. Text fields with their own surface use `fieldStyle` (`design/field.ts`).
