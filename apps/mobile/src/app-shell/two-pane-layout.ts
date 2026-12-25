/** A list beside its detail: the list's width, and the least room both need. */
export const LIST_PANE_WIDTH = 380;
const TWO_PANE_MIN_WIDTH = 900;
/** Phones on their side are wide enough but too short for two panes. */
const TWO_PANE_MIN_HEIGHT = 600;

/** Whether a window shows a list and its detail side by side. */
export const fitsTwoPanes = ({
  width,
  height,
}: {
  readonly width: number;
  readonly height: number;
}): boolean => width >= TWO_PANE_MIN_WIDTH && height >= TWO_PANE_MIN_HEIGHT;
