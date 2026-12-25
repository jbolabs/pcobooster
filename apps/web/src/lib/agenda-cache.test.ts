import type { Plan } from "@pcobooster/planning-center-models/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  readSavedAgendaWindow,
  readSavedMySchedule,
  writeSavedAgendaWindow,
  writeSavedMySchedule,
} from "@/lib/agenda-cache";

const PACIFIC = "America/Los_Angeles";
const SAVED_AT = Date.parse("2026-12-24T18:00:00.000Z");

const installBrowser = () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return storage.size;
      },
      getItem: (key: string) => storage.get(key) ?? null,
      key: (index: number) => [...storage.keys()][index] ?? null,
      removeItem: (key: string) => {
        storage.delete(key);
      },
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    },
  });
  vi.useFakeTimers();
  vi.setSystemTime(SAVED_AT);
};

const plan = (id: string, sortDate: string): Plan => ({
  id,
  title: id,
  planningCenterUrl: `https://services.planningcenteronline.com/plans/${id}`,
  createdAt: new Date("2026-11-01T00:00:00.000Z"),
  sortDate: new Date(sortDate),
});

const page = (planId: string, nextOffset: number | null) => ({
  entries: [
    {
      id: "assignment-1",
      status: "pending" as const,
      canAnswerByTime: false,
      serviceTimes: [],
      otherTimeIds: [],
      planId,
      serviceTypeId: "st-1",
      serviceTypeName: "Sunday",
      sortDate: new Date("2026-12-27T17:00:00.000Z"),
      assignment: "Band: Keys",
    },
  ],
  nextOffset,
});

describe(readSavedAgendaWindow, () => {
  beforeEach(installBrowser);

  // 9 PM on the 24th in Los Angeles is already the 25th in UTC.
  const plans = [
    plan("christmas-eve", "2026-12-25T05:00:00.000Z"),
    plan("sunday", "2026-12-27T17:00:00.000Z"),
  ];

  it("opens with the plans saved earlier the same day", () => {
    writeSavedAgendaWindow("st-1", "2026-12-24", plans);
    expect(readSavedAgendaWindow("st-1", "2026-12-24", PACIFIC)).toStrictEqual({
      savedAt: SAVED_AT,
      data: plans,
    });
  });

  it("the next day, leaves out yesterday's plans and counts as stale", () => {
    writeSavedAgendaWindow("st-1", "2026-12-24", plans);
    const saved = readSavedAgendaWindow("st-1", "2026-12-25", PACIFIC);
    expect({
      savedAt: saved?.savedAt,
      planIds: saved?.data.map(({ id }) => id),
    }).toStrictEqual({ savedAt: 0, planIds: ["sunday"] });
  });

  it.each(["2027-01-23", "2026-12-23"])(
    "shows nothing saved for a window starting %s, outside the saved one",
    (startDay) => {
      writeSavedAgendaWindow("st-1", "2026-12-24", plans);
      writeSavedAgendaWindow("st-2", startDay, plans);
      expect(
        ["st-1", "st-2"].map(
          (id) => readSavedAgendaWindow(id, startDay, PACIFIC)?.data.length
        )
      ).toStrictEqual([undefined, 2]);
    }
  );
});

describe(readSavedMySchedule, () => {
  beforeEach(installBrowser);

  it("restores every page with the offset it was asked for", () => {
    writeSavedMySchedule([page("a", 25), page("b", 50), page("c", null)]);
    const saved = readSavedMySchedule();
    expect({
      pageParams: saved?.data.pageParams,
      planIds: saved?.data.pages.map(({ entries }) => entries[0]?.planId),
    }).toStrictEqual({ pageParams: [0, 25, 50], planIds: ["a", "b", "c"] });
  });

  it("keeps the last whole schedule while a new one is partly loaded", () => {
    writeSavedMySchedule([page("whole", null)]);
    writeSavedMySchedule([page("partial", 25)]);
    expect(readSavedMySchedule()?.data.pages[0]?.entries[0]?.planId).toBe(
      "whole"
    );
  });
});
