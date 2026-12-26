import type { RegisterableHotkey } from "@tanstack/react-hotkeys";

export const SIDEBAR_TOGGLE_HOTKEY =
  "Mod+B" as const satisfies RegisterableHotkey;

export const COMMAND_PALETTE_HOTKEY =
  "Mod+K" as const satisfies RegisterableHotkey;

export const SHORTCUTS_PALETTE_HOTKEY =
  "Mod+/" as const satisfies RegisterableHotkey;

export const PREVIOUS_PLAN_HOTKEY = "[" as const satisfies RegisterableHotkey;
export const NEXT_PLAN_HOTKEY = "]" as const satisfies RegisterableHotkey;

/** Press G, then the section's letter. */
export const SECTION_HOTKEYS = {
  services: ["G", "S"],
  weeks: ["G", "W"],
  mySchedule: ["G", "M"],
  people: ["G", "P"],
  songs: ["G", "O"],
} as const satisfies Record<string, RegisterableHotkey>;

/** A plan's views, by the order of their tabs. */
export const PLAN_VIEW_HOTKEYS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
] as const satisfies readonly RegisterableHotkey[];

/** Keys on Services, People, and Songs; they skip text fields. */
export const LIST_SHORTCUTS = {
  search: { id: "list.search", label: "Search this page", binding: "/" },
  next: { id: "list.next", label: "Next row", binding: "J" },
  previous: { id: "list.previous", label: "Previous row", binding: "K" },
} as const satisfies Record<
  string,
  { id: string; label: string; binding: RegisterableHotkey }
>;

export const APP_SHORTCUTS = [
  {
    id: "command.palette",
    label: "Search or jump to anything",
    binding: COMMAND_PALETTE_HOTKEY,
  },
  {
    id: "sidebar.toggle",
    label: "Toggle sidebar",
    binding: SIDEBAR_TOGGLE_HOTKEY,
  },
  {
    id: "plan.previousPlan",
    label: "Previous plan of the same service",
    binding: PREVIOUS_PLAN_HOTKEY,
  },
  {
    id: "plan.nextPlan",
    label: "Next plan of the same service",
    binding: NEXT_PLAN_HOTKEY,
  },
  {
    id: "shortcuts.palette",
    label: "Keyboard shortcuts",
    binding: SHORTCUTS_PALETTE_HOTKEY,
  },
] as const;

/** Weeks: around the grid from whatever has focus in it. */
export const WEEKS_SHORTCUTS = [
  { id: "weeks.next", label: "Next week", binding: "ArrowRight" },
  { id: "weeks.previous", label: "Previous week", binding: "ArrowLeft" },
  { id: "weeks.down", label: "Row below", binding: "ArrowDown" },
  { id: "weeks.up", label: "Row above", binding: "ArrowUp" },
] as const satisfies readonly {
  id: string;
  label: string;
  binding: RegisterableHotkey;
}[];

/** Takes back the last change to a plan's order or its times. */
export const UNDO_HOTKEY = "Mod+Z" satisfies RegisterableHotkey;

/** Plan builder keys; they act on the selected run sheet row and skip text fields. */
export const PLAN_BUILDER_SHORTCUTS = [
  { id: "plan.next", label: "Next row", binding: "J" },
  { id: "plan.previous", label: "Previous row", binding: "K" },
  {
    id: "plan.extendDown",
    label: "Select the next row too",
    binding: "Shift+J",
  },
  {
    id: "plan.extendUp",
    label: "Select the previous row too",
    binding: "Shift+K",
  },
  { id: "plan.moveDown", label: "Move row down", binding: "Alt+ArrowDown" },
  { id: "plan.moveUp", label: "Move row up", binding: "Alt+ArrowUp" },
  {
    id: "plan.details",
    label: "Edit the row’s details",
    binding: "Enter",
  },
  { id: "plan.addSong", label: "Add a song", binding: "/" },
  { id: "plan.addHeader", label: "Add a header", binding: "H" },
  { id: "plan.addItem", label: "Add an item", binding: "I" },
  { id: "plan.duplicate", label: "Duplicate the row", binding: "D" },
  { id: "plan.remove", label: "Remove the row", binding: "Backspace" },
  { id: "plan.undo", label: "Undo", binding: UNDO_HOTKEY },
  { id: "plan.redo", label: "Redo", binding: "Mod+Shift+Z" },
  {
    id: "plan.clear",
    label: "Leave details, then clear the selection",
    binding: "Escape",
  },
] as const satisfies readonly {
  id: string;
  label: string;
  binding: RegisterableHotkey;
}[];

export const NEXT_SONG_SHORTCUT = {
  id: "song.next",
  label: "Next song",
  binding: "ArrowRight",
} as const satisfies {
  id: string;
  label: string;
  binding: RegisterableHotkey;
};
export const PREVIOUS_SONG_SHORTCUT = {
  id: "song.previous",
  label: "Previous song",
  binding: "ArrowLeft",
} as const satisfies {
  id: string;
  label: string;
  binding: RegisterableHotkey;
};

/** The file dialog's keys: step through the plan's songs without closing it. */
export const FILE_DIALOG_SHORTCUTS = [
  NEXT_SONG_SHORTCUT,
  PREVIOUS_SONG_SHORTCUT,
] as const satisfies readonly {
  id: string;
  label: string;
  binding: RegisterableHotkey;
}[];

/** Practice keys: step through the songs and run the player; they skip text fields. */
export const PRACTICE_SHORTCUTS = [
  { id: "practice.next", label: "Next song", binding: "J" },
  { id: "practice.previous", label: "Previous song", binding: "K" },
  { id: "practice.play", label: "Play or pause the track", binding: "Space" },
  { id: "practice.back", label: "Back 5 seconds", binding: "ArrowLeft" },
  { id: "practice.forward", label: "Forward 5 seconds", binding: "ArrowRight" },
  {
    id: "practice.loop",
    label: "Start or stop looping a section",
    binding: "L",
  },
  { id: "practice.click", label: "Start or stop the click", binding: "C" },
] as const satisfies readonly {
  id: string;
  label: string;
  binding: RegisterableHotkey;
}[];

export type PracticeShortcutId = (typeof PRACTICE_SHORTCUTS)[number]["id"];

/** The key a practice shortcut is bound to. */
export const practiceBinding = (id: PracticeShortcutId): RegisterableHotkey => {
  const found = PRACTICE_SHORTCUTS.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`Unknown practice shortcut: ${id}`);
  }
  return found.binding;
};
