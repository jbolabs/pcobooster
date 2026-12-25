import type { Plan } from "@pcobooster/planning-center-models/types";

export interface PlanTitlesDraft {
  readonly title: string;
  readonly seriesTitle: string;
}

/** Only the titles that changed, so a retry can't undo someone else's edit to the other. */
export type PlanTitlesEdit = Partial<PlanTitlesDraft>;

export const planTitlesOf = (
  plan: Pick<Plan, "title" | "seriesTitle">
): PlanTitlesDraft => ({
  title: plan.title,
  seriesTitle: plan.seriesTitle ?? "",
});

/** What a draft changes, or null when it reads the same as what is saved. */
export const planTitlesEdit = (
  saved: PlanTitlesDraft,
  draft: PlanTitlesDraft
): PlanTitlesEdit | null => {
  const title = draft.title.trim();
  const seriesTitle = draft.seriesTitle.trim();
  const edit = {
    ...(title === saved.title.trim() ? undefined : { title }),
    ...(seriesTitle === saved.seriesTitle.trim() ? undefined : { seriesTitle }),
  };
  return Object.keys(edit).length === 0 ? null : edit;
};

/** The saved titles an edit replaces, for putting them back. */
export const replacedTitles = (
  saved: PlanTitlesDraft,
  edit: PlanTitlesEdit
): PlanTitlesEdit => ({
  ...(edit.title === undefined ? undefined : { title: saved.title }),
  ...(edit.seriesTitle === undefined
    ? undefined
    : { seriesTitle: saved.seriesTitle }),
});
