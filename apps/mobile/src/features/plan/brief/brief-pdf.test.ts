import { describe, expect, it } from "vitest";

import { briefDays, briefPageHtml } from "./brief-page";
import type { Brief } from "./brief-page";
import { briefFileName, printBrief } from "./brief-pdf";

const ZONE = "America/Los_Angeles";

const brief: Brief = {
  title: "Rooted",
  detail: "Sun, Dec 28 · Sunday Gathering",
  clock: "9:00 AM service",
  times: [
    {
      id: "t1",
      name: "Rehearsal",
      startsAt: new Date("2026-12-27T03:00:00Z"),
      called: ["Band"],
    },
    {
      id: "t2",
      name: "Service",
      startsAt: new Date("2026-12-28T17:00:00Z"),
      called: [],
    },
  ],
  order: [
    {
      id: "h1",
      kind: "header",
      song: null,
      title: "Worship",
      startsAt: null,
      length: null,
      key: null,
      arrangement: "",
      sequence: [],
      isStartAbout: false,
      keyChange: null,
      description: "",
      leaders: [],
      notes: [],
    },
    {
      id: "s1",
      kind: "song",
      song: null,
      title: "Morning Light",
      startsAt: new Date("2026-12-28T17:05:00Z"),
      length: 330,
      key: "Bb to C#",
      arrangement: "Acoustic · 72 BPM",
      sequence: ["Verse 1", "Chorus 1"],
      isStartAbout: false,
      keyChange: null,
      description: "<script>alert(1)</script> Start & build",
      leaders: [],
      notes: [],
    },
  ],
  notes: [
    {
      id: "n1",
      name: "Parking",
      notes: [
        { id: "n2", content: "Use the <north> lot", teams: ["Band", "Vocals"] },
      ],
    },
  ],
  rehearsal: {
    songs: [
      {
        id: "s1",
        title: "Morning Light",
        key: "Bb to C#",
        newcomers: {
          total: 11,
          people: [
            {
              personId: "p1",
              name: "Riley Stone",
              positions: ["Drums"],
              serviceTimes: [],
            },
          ],
        },
        notes: ["Last time in G"],
      },
    ],
    newToEverySong: [
      {
        personId: "p2",
        name: "Casey Monroe",
        positions: ["Alto"],
        serviceTimes: [],
      },
    ],
  },
  teams: [
    {
      id: "band",
      name: "Band",
      positions: [
        {
          id: "drums",
          name: "Drums",
          people: [{ id: "p1", name: "Avery Woods", confirmed: false }],
          openCount: 2,
        },
      ],
    },
  ],
};

/** The words on the page in reading order, as someone holding it sees them. */
const wordsOn = (html: string): string =>
  html
    .slice(html.indexOf("<body"))
    .replaceAll(/<[^>]+>/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim();

/** A printer whose page holds text up to `fits` points tall, printing at iOS's 80%. */
const printerFor = (fits: number) => async (html: string) => {
  const size =
    0.8 * Number(/font-size: (?<size>[\d.]+)px/u.exec(html)?.groups?.size);
  return await Promise.resolve({
    base64: `printed at ${size}`,
    numberOfPages: size <= fits ? 1 : 2,
  });
};

describe("the brief on paper", () => {
  it("prints the times, the order with its clock and key, and the team", () => {
    expect(wordsOn(briefPageHtml(brief, ZONE, 11))).toBe(
      "Rooted Sun, Dec 28 · Sunday Gathering " +
        "Times Sat, Dec 26 7:00 PM Rehearsal Band Mon, Dec 28 9:00 AM Service " +
        "Rehearse first Morning Light B♭ to C♯ New to 1 of 11 · Last time in G 1 person is new to every song " +
        "Team Band Drums Avery Woods not confirmed 2 open " +
        "Order 9:00 AM service Worship 9:05 AM Morning Light B♭ to C♯ Acoustic · 72 BPM " +
        "Verse 1, Chorus 1 &lt;script&gt;alert(1)&lt;/script&gt; Start &amp; build 5:30 " +
        "Notes Parking Use the &lt;north&gt; lot For Band, Vocals"
    );
  });

  it("says what is missing from an empty plan", () => {
    expect(
      wordsOn(
        briefPageHtml(
          {
            ...brief,
            clock: null,
            times: [],
            order: [],
            notes: [],
            rehearsal: null,
            teams: [],
          },
          ZONE,
          11
        )
      )
    ).toBe(
      "Rooted Sun, Dec 28 · Sunday Gathering Times No times yet Team No one is scheduled yet Order Nothing in the order yet"
    );
  });

  it("says so when the notes couldn’t be read", () => {
    expect(
      wordsOn(briefPageHtml({ ...brief, order: [], notes: null }, ZONE, 11))
    ).toContain("Nothing in the order yet Notes Couldn’t load the notes");
  });

  it("names a day only when the times span several", () => {
    expect(
      briefDays(brief.times, ZONE).map(({ label }) => label)
    ).toStrictEqual(["Sat, Dec 26", "Mon, Dec 28"]);
    expect(
      briefDays(brief.times.slice(1), ZONE).map(({ label }) => label)
    ).toStrictEqual([null]);
  });

  it("names the file after the plan and its day", () => {
    expect(briefFileName(brief)).toBe("Rooted, Sun, Dec 28 brief.pdf");
    expect(briefFileName({ ...brief, title: "AM/PM", detail: "" })).toBe(
      "AM PM brief.pdf"
    );
  });
});

describe("fitting the brief on one page", () => {
  it("uses the largest text that fits", async () => {
    await expect(
      printBrief(brief, ZONE, printerFor(12))
    ).resolves.toStrictEqual({
      base64: "printed at 11",
      numberOfPages: 1,
    });
    await expect(
      printBrief(brief, ZONE, printerFor(10))
    ).resolves.toStrictEqual({
      base64: "printed at 10",
      numberOfPages: 1,
    });
  });

  it("runs onto a second page rather than shrink past reading size", async () => {
    await expect(printBrief(brief, ZONE, printerFor(5))).resolves.toStrictEqual(
      {
        base64: "printed at 9",
        numberOfPages: 2,
      }
    );
  });
});
