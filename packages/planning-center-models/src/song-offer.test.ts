import { describe, expect, it } from "vitest";

import { nearbyPlaysOf, songsOnOffer, splitSongOffer } from "./song-offer";

const song = (id: string, lastScheduledAt: string) => ({
  id,
  title: id,
  author: "",
  themes: "",
  hidden: false,
  lastScheduledAt: new Date(lastScheduledAt),
});

/** For Sunday Nov 1 at the "sunday" service, chosen on Wednesday Oct 7. */
const now = new Date("2026-10-07T17:00:00Z");
const plan = {
  planId: "nov-1",
  serviceTypeId: "sunday",
  planDate: new Date("2026-11-01T18:00:00Z"),
};
const nearby = (
  songs: Parameters<typeof nearbyPlaysOf>[0],
  histories: Parameters<typeof nearbyPlaysOf>[1]
) =>
  nearbyPlaysOf(songs, histories, plan, {
    now,
    timeZone: "America/Los_Angeles",
  });

const rested = song("rested", "2026-09-06T17:00:00Z");
const midweek = song("midweek", "2026-08-30T17:00:00Z");
const lastWeek = song("last week", "2026-10-04T17:00:00Z");
const comingUp = song("coming up", "2026-10-11T17:00:00Z");
const suggestions = {
  recentlyPlayed: [lastWeek, rested, midweek],
  comingUp: [comingUp],
  resting: [],
};
const offered = [
  { song: midweek, lastSung: new Date("2026-08-30T17:00:00Z") },
  { song: rested, lastSung: new Date("2026-09-06T17:00:00Z") },
];
/** Midweek has the song on Wednesday evening, Oct 28 in Los Angeles and Oct 29 in UTC. */
const nearbyPlays = nearby(
  [midweek, rested, lastWeek, comingUp],
  new Map([
    [
      "midweek",
      {
        entries: [
          {
            planId: "oct-28",
            serviceTypeId: "midweek",
            serviceTypeName: "Midweek",
            sortDate: new Date("2026-10-29T02:00:00Z"),
          },
        ],
      },
    ],
  ])
);

const idsOf = ({ ready, songs }: ReturnType<typeof splitSongOffer>) => ({
  ready: ready.map((entry) => entry.song.id),
  songs: songs.map(({ id }) => id),
});

describe(nearbyPlaysOf, () => {
  it("names the service once a history is read, and only the day before that", () => {
    expect(
      [...nearbyPlays].map(([id, { label }]) => [id, label])
    ).toStrictEqual([
      ["midweek", "Midweek, Oct 28"],
      ["coming up", "Oct 11"],
    ]);
  });
});

describe(splitSongOffer, () => {
  it("lists rested songs, then the rest by how near today they are", () => {
    expect(
      songsOnOffer(suggestions, offered, now).map(({ id }) => id)
    ).toStrictEqual(["midweek", "rested", "last week", "coming up"]);
  });

  it("moves a song another service has nearby out of the rested ones", () => {
    const offer = splitSongOffer(suggestions, offered, {
      nearbyPlays,
      heldReadyIds: null,
      now,
    });
    expect({ ...idsOf(offer), hasComingUp: offer.hasComingUp }).toStrictEqual({
      ready: ["rested"],
      songs: ["last week", "coming up", "midweek"],
      hasComingUp: true,
    });
  });

  it("keeps the rested ones in place once held", () => {
    expect(
      idsOf(
        splitSongOffer(suggestions, offered, {
          nearbyPlays,
          heldReadyIds: new Set(["midweek", "rested"]),
          now,
        })
      )
    ).toStrictEqual({
      ready: ["midweek", "rested"],
      songs: ["last week", "coming up"],
    });
  });
});
