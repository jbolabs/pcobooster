/**
 * A plan's set, reviewed the way the Services page reviews it: the key change into each song with
 * ways to smooth a rough one, and songs repeated from recent weeks. Carries the order of service
 * only; who is serving is never read.
 */
import type { EarlierPlays } from "@pcobooster/planning-center-models/earlier-plays";
import {
  suggestionNote,
  transitionSuggestions,
} from "@pcobooster/planning-center-models/key-transition-advice";
import { buildPlanInsights } from "@pcobooster/planning-center-models/plan-set-insights";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

/** Ideas offered for one key change that needs a hand. */
const IDEAS = 2;

export interface ReviewedItem {
  readonly title: string;
  readonly type: PlanItem["itemType"];
  readonly lengthSeconds: number | null;
  songId?: string;
  readonly arrangement?: string | null;
  readonly key?: string | null;
  /** The change from the song before it in the same section. */
  keyChange?: {
    readonly from: string;
    readonly to: string;
    readonly rating: "smooth" | "worth-a-look" | "rough";
    readonly why: string;
    readonly ideas: readonly string[];
  };
  /** Set when the song is also on a plan in the four weeks before this one. */
  daysSinceLastSung?: number;
}

export interface SetReview {
  readonly items: readonly ReviewedItem[];
  readonly totalSeconds: number;
}

export const reviewSet = (
  items: readonly PlanItem[],
  planDate: Date | null,
  /** From the songs' histories, where they were read. */
  earlierPlays: EarlierPlays
): SetReview => {
  const { transitions, recentPlays } = buildPlanInsights(
    items,
    planDate,
    earlierPlays
  );
  let totalSeconds = 0;
  const reviewed = items.map((item): ReviewedItem => {
    totalSeconds += item.length ?? 0;
    const base = {
      title: item.title,
      type: item.itemType,
      lengthSeconds: item.length,
    };
    if (item.itemType !== "song") {
      return base;
    }
    const transition = transitions.get(item.id);
    const daysSinceLastSung = recentPlays.get(item.id);
    const song: ReviewedItem = {
      ...base,
      arrangement: item.arrangement?.name ?? null,
      key: item.key?.startingKey ?? null,
    };
    if (item.song !== null) {
      song.songId = item.song.id;
    }
    if (transition !== undefined) {
      song.keyChange = {
        from: transition.from,
        to: transition.to,
        rating: transition.level,
        why:
          transition.bridgedBy === null
            ? transition.description
            : `${transition.description}, covered by ${transition.bridgedBy}`,
        ideas:
          transition.level === "smooth"
            ? []
            : transitionSuggestions(transition, transition.kind)
                .slice(0, IDEAS)
                .map(suggestionNote),
      };
    }
    if (daysSinceLastSung !== undefined) {
      song.daysSinceLastSung = daysSinceLastSung;
    }
    return song;
  });
  return { items: reviewed, totalSeconds };
};
