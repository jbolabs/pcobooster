import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { readAwayEvents } from "@/lib/calendar-file";

const calendar = (...events: string[][]) =>
  strToU8(
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Test//EN",
      ...events.flatMap((lines, index) => [
        "BEGIN:VEVENT",
        ...(lines.some((line) => line.startsWith("UID"))
          ? []
          : [`UID:event-${index}`]),
        ...lines,
        "END:VEVENT",
      ]),
      "END:VCALENDAR",
    ].join("\r\n")
  );

const read = (bytes: Uint8Array) =>
  readAwayEvents(bytes, {
    todayKey: "2026-10-01",
    orgTimeZone: "America/Los_Angeles",
  }).map(({ title, startDay, endDay }) => [title, startDay, endDay]);

describe("reading a calendar file", () => {
  it("ends an all-day event on its last day, not the day after", () => {
    expect(
      read(
        calendar(
          [
            "SUMMARY:Family trip",
            "DTSTART;VALUE=DATE:20261010",
            "DTEND;VALUE=DATE:20261013",
          ],
          ["SUMMARY:Anniversary", "DTSTART;VALUE=DATE:20261020"]
        )
      )
    ).toStrictEqual([
      ["Family trip", "2026-10-10", "2026-10-12"],
      ["Anniversary", "2026-10-20", "2026-10-20"],
    ]);
  });

  it("leaves out appointments, late nights, cancelled events and the past", () => {
    expect(
      read(
        calendar(
          [
            "SUMMARY:Dentist",
            "DTSTART:20261005T140000",
            "DTEND:20261005T150000",
          ],
          [
            "SUMMARY:Late show",
            "DTSTART:20261006T220000",
            "DTEND:20261007T010000",
          ],
          [
            "SUMMARY:Called off",
            "STATUS:CANCELLED",
            "DTSTART;VALUE=DATE:20261008",
          ],
          ["SUMMARY:Last month", "DTSTART;VALUE=DATE:20260908"],
          ["SUMMARY:Away", "DTSTART;VALUE=DATE:20261009"]
        )
      )
    ).toStrictEqual([["Away", "2026-10-09", "2026-10-09"]]);
  });

  it("keeps a timed trip on the days written in it, and reads UTC in the church's zone", () => {
    expect(
      read(
        calendar(
          [
            "SUMMARY:Tokyo",
            "DTSTART;TZID=Asia/Tokyo:20261009T080000",
            "DTEND;TZID=Asia/Tokyo:20261012T000000",
          ],
          [
            // 6 PM Friday to 8 PM Sunday, Pacific.
            "SUMMARY:Retreat",
            "DTSTART:20261017T010000Z",
            "DTEND:20261019T030000Z",
          ]
        )
      )
    ).toStrictEqual([
      ["Tokyo", "2026-10-09", "2026-10-11"],
      ["Retreat", "2026-10-16", "2026-10-18"],
    ]);
  });

  it("starts a trip already under way today", () => {
    expect(
      read(
        calendar([
          "SUMMARY:Sabbatical",
          "DTSTART;VALUE=DATE:20260901",
          "DTEND;VALUE=DATE:20261101",
        ])
      )
    ).toStrictEqual([["Sabbatical", "2026-10-01", "2026-10-31"]]);
  });

  it("lists each repeat in the next year, with moved and skipped ones applied", () => {
    expect(
      read(
        calendar(
          [
            "UID:camp",
            "SUMMARY:Camp",
            "DTSTART;VALUE=DATE:20261002",
            "RRULE:FREQ=MONTHLY;COUNT=4",
            "EXDATE;VALUE=DATE:20261102",
          ],
          [
            "UID:camp",
            "SUMMARY:Winter camp",
            "RECURRENCE-ID;VALUE=DATE:20261202",
            "DTSTART;VALUE=DATE:20261205",
          ],
          [
            "UID:birthday",
            "SUMMARY:Birthday",
            "DTSTART;VALUE=DATE:19900315",
            "RRULE:FREQ=YEARLY",
          ]
        )
      )
    ).toStrictEqual([
      ["Camp", "2026-10-02", "2026-10-02"],
      ["Winter camp", "2026-12-05", "2026-12-05"],
      ["Camp", "2027-01-02", "2027-01-02"],
      ["Birthday", "2027-03-15", "2027-03-15"],
    ]);
  });

  it("reads the calendars inside a Google Calendar export", () => {
    const trip = calendar(["SUMMARY:Trip", "DTSTART;VALUE=DATE:20261010"]);
    const work = calendar(["SUMMARY:Offsite", "DTSTART;VALUE=DATE:20261014"]);
    expect(
      read(
        zipSync({
          "me@example.com.ics": trip,
          "Work.ics": work,
          "notes.txt": strToU8("hello"),
        })
      )
    ).toStrictEqual([
      ["Trip", "2026-10-10", "2026-10-10"],
      ["Offsite", "2026-10-14", "2026-10-14"],
    ]);
  });

  it("refuses a file that is not a calendar", () => {
    expect(() => read(strToU8("Name,Date\nTrip,Oct 10"))).toThrow(Error);
    expect(() => read(zipSync({ "notes.txt": strToU8("hello") }))).toThrow(
      "This file has no calendar in it."
    );
  });
});
