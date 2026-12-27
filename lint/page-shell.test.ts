import { readFileSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const repositoryRoot = join(import.meta.dirname, "..");
const productSource = "apps/web/src";

/** The shell every page in the sidebar inset renders through (`PageShell`, `PageScrollArea`). */
const pageShellPath = "apps/web/src/components/page-shell.tsx";
/** Sets `--page-gutter` for the inset. */
const appShellPath = "apps/web/src/components/app-shell.tsx";
const sharedUiDirectory = "apps/web/src/components/ui/";

/** Pages that render outside the sidebar inset, and so outside `PageShell`. */
const outsideInset = new Map([
  [
    "apps/web/src/components/auth/auth-sign-in-card.tsx",
    "the signed-out sign-in screen",
  ],
  [
    "apps/web/src/components/demo/demo-entry.tsx",
    "the demo entry screen before sign-in",
  ],
  [
    "apps/web/src/routes/connect.tsx",
    "the screen an AI assistant sends people to",
  ],
  [
    "apps/web/src/components/live/live-screen.tsx",
    "the full-screen view that follows a service",
  ],
]);

/** Vertical scrollers that are not the page: overlays and boxed panels scroll inside themselves. */
const panelScrollers = new Map([
  [
    "apps/web/src/components/live/live-screen.tsx",
    "the full-screen live view, outside the inset",
  ],
  [
    "apps/web/src/components/songs/song-newcomers-mark.tsx",
    "the names in a popover",
  ],
  ["apps/web/src/components/people/fill-in-dialog.tsx", "scrolls its list"],
  [
    "apps/web/src/components/my-schedule/block-days-dialog.tsx",
    "a dialog body on phones",
  ],
  [
    "apps/web/src/components/my-schedule/import-calendar.tsx",
    "a dialog's list of events",
  ],
  [
    "apps/web/src/components/schedule/plan-files-browser.tsx",
    "the plan file dialog list",
  ],
  [
    "apps/web/src/components/schedule/new-plan-dialog.tsx",
    "the new plan sheet's fields on short phones",
  ],
  [
    "apps/web/src/components/schedule/new-plan-source-field.tsx",
    "templates and past plans in a popover",
  ],
  [
    "apps/web/src/components/schedule/plan-file-viewer.tsx",
    "the file dialog image viewer and audio player",
  ],
  [
    "apps/web/src/components/schedule/file-pdf-reader.tsx",
    "the file dialog PDF reader",
  ],
  ["apps/web/src/components/mobile-menu.tsx", "the phone menu overlay"],
  [
    "apps/web/src/components/schedule/add-song-palette.tsx",
    "the song dialog's preview column",
  ],
  [
    "apps/web/src/components/schedule/key-transition-popover.tsx",
    "the key change popover, capped to the room beside its trigger",
  ],
  [
    "apps/web/src/components/schedule/weeks-team-heading.tsx",
    "the popover naming who is away",
  ],
  [
    "apps/web/src/components/schedule/plan-item-pane.tsx",
    "the plan builder's details pane",
  ],
  [
    "apps/web/src/components/access/access-review.tsx",
    "a dialog body on phones",
  ],
  [
    "apps/web/src/components/schedule/plan-person-edit-dialog.tsx",
    "a dialog body",
  ],
  ["apps/web/src/components/schedule/fill-lineup-dialog.tsx", "a dialog body"],
  ["apps/web/src/components/schedule/usual-spots-dialog.tsx", "a dialog body"],
  [
    "apps/web/src/components/schedule/songs-done-count.tsx",
    "a popover's list of songs",
  ],
  [
    "apps/web/src/components/schedule/leader-search-dialog.tsx",
    "a dialog's list of people",
  ],
  [
    "apps/web/src/components/schedule/plan-time-edit-dialog.tsx",
    "a dialog body on phones",
  ],
  [
    "apps/web/src/components/schedule/plan-time-create-dialog.tsx",
    "a dialog body",
  ],
  [
    "apps/web/src/components/schedule/schedule-view-tab.tsx",
    "Assign's position list column",
  ],
  [
    "apps/web/src/components/practice/practice-tab.tsx",
    "Practice's setlist column",
  ],
  [
    "apps/web/src/components/practice/practice-stage.tsx",
    "an item's notes above its chart, capped so the chart keeps its room",
  ],
  [
    "apps/web/src/components/people/schedule-person-button.tsx",
    "the popover's list of open positions",
  ],
  [
    "apps/web/src/components/schedule/upcoming-plan-picker.tsx",
    "the popover's list of upcoming plans",
  ],
  [
    "apps/web/src/components/songs/chord-chart-import-dialog.tsx",
    "a dialog's preformatted preview",
  ],
  [
    "apps/web/src/components/songs/lyrics-search-panel.tsx",
    "a fixed-height results box",
  ],
  [
    "apps/web/src/components/songs/chord-chart-editor-page.tsx",
    "the boxed PDF preview pane beside the chart editor",
  ],
  [
    "apps/web/src/components/command-palette/shortcuts-dialog.tsx",
    "a dialog body",
  ],
  [
    "apps/web/src/components/schedule/pasted-songs-dialog.tsx",
    "the dialog's list of pasted songs",
  ],
  [
    "apps/web/src/components/schedule/later-plans-form.tsx",
    "the dialog's list of plans",
  ],
  [
    "apps/web/src/components/schedule/trade-weeks-dialog.tsx",
    "the dialog's lists of people",
  ],
  [
    "apps/web/src/components/songs/repeat-set-dialog.tsx",
    "the dialog's list of songs from a played set",
  ],
]);

const mainElementPattern = /<main\b/u;
const pageGutterPattern = /--page-gutter|\bpage-gutters\b/u;
const verticalScrollerPattern =
  /\boverflow-(?:y-)?(?:auto|scroll)\b|components\/ui\/scroll-area/u;

const walkFiles = (root: string): string[] =>
  readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      return walkFiles(path);
    }
    return extname(entry.name) === ".tsx" && !entry.name.endsWith(".test.tsx")
      ? [path]
      : [];
  });

const productFiles = walkFiles(join(repositoryRoot, productSource))
  .map((path) => ({
    path: relative(repositoryRoot, path),
    contents: readFileSync(path, "utf8"),
  }))
  .filter(
    ({ path }) => path !== pageShellPath && !path.startsWith(sharedUiDirectory)
  );

/** Files matching `pattern`, minus `exceptions`; unused exceptions are violations too. */
const violationsOf = (
  pattern: RegExp,
  exceptions: Map<string, string>,
  fix: string
): string[] => {
  const matched = productFiles.filter(({ contents }) => pattern.test(contents));
  const matchedPaths = new Set(matched.map(({ path }) => path));
  return [
    ...matched
      .filter(({ path }) => !exceptions.has(path))
      .map(({ path }) => `${path}: ${fix}`),
    ...[...exceptions.keys()]
      .filter((path) => !matchedPaths.has(path))
      .map((path) => `${path} no longer matches; remove its exception`),
  ];
};

describe("page shell", () => {
  it("renders every inset page through PageShell", () => {
    expect(
      violationsOf(
        mainElementPattern,
        outsideInset,
        `render the page with PageShell from ${pageShellPath} instead of its own <main>`
      )
    ).toStrictEqual([]);
  });

  it("scrolls pages only through PageShell and PageScrollArea", () => {
    expect(
      violationsOf(
        verticalScrollerPattern,
        panelScrollers,
        `scroll the page with PageShell or PageScrollArea from ${pageShellPath}, so its scrollbar sits on the inset edge`
      )
    ).toStrictEqual([]);
  });

  it("leaves the page gutter to the shell", () => {
    expect(
      violationsOf(
        pageGutterPattern,
        new Map([[appShellPath, "sets the gutter for the inset"]]),
        `use PageShell or PageScrollArea from ${pageShellPath} instead of --page-gutter`
      )
    ).toStrictEqual([]);
  });

  it("gives every browser-rendered page a skeleton for the server to send", () => {
    // Without one, `ssr: "data-only"` sends an empty page until its code has loaded.
    expect(
      productFiles
        .filter(
          ({ contents }) =>
            /\bssr: "data-only"/u.test(contents) &&
            !/\bpendingComponent:/u.test(contents)
        )
        .map(({ path }) => path)
    ).toStrictEqual([]);
  });
});
