import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import { setSongsOf } from "@pcobooster/planning-center-models/recent-sets";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

const songLine = ({ title, key }: PlanItem): string => {
  const keyLabel = keyLabelOf(key);
  return keyLabel === null ? title : `${title} (${keyLabel})`;
};

const songLines = (items: readonly PlanItem[]): string[] => {
  const { songs, spares } = setSongsOf(items);
  return [
    ...songs.map((song, index) => `${index + 1}. ${songLine(song)}`),
    ...spares.flatMap(({ reason, songs: setAside }) =>
      setAside.map((song) => `${reason}: ${songLine(song)}`)
    ),
  ];
};

/**
 * A plan's songs and keys as a message for a group chat, which can also be pasted back into
 * "Add song". Services that sing the same songs share one list.
 */
export const setListText = (
  date: string | null,
  services: readonly {
    /** When it starts, for a plan that holds several. */
    readonly time: string | null;
    readonly items: readonly PlanItem[];
  }[]
): string => {
  const lists = new Map<string, string[]>();
  for (const { time, items } of services) {
    const songs = songLines(items).join("\n");
    if (songs !== "") {
      lists.set(songs, [
        ...(lists.get(songs) ?? []),
        ...(time === null ? [] : [time]),
      ]);
    }
  }
  return [...lists]
    .map(([songs, times]) => {
      const heading = [
        ...(date === null ? [] : [date]),
        ...(lists.size === 1 ? [] : times),
      ].join(", ");
      return heading === "" ? songs : `${heading}:\n${songs}`;
    })
    .join("\n\n");
};
