import { unreplacedDeclines } from "@pcobooster/api/modules/planning-center/unreplaced-declines";
import { describe, expect, it } from "vitest";

const NOV_1 = "2026-11-01T12:00:00Z";
const NOV_5 = "2026-11-05T12:00:00Z";
const NOV_6 = "2026-11-06T12:00:00Z";
const NOV_9 = "2026-11-09T12:00:00Z";

const declined = (personId: string, statusUpdatedAt: string | null) => ({
  personId,
  declined: true,
  createdAt: NOV_1,
  statusUpdatedAt,
});

const serving = (personId: string, createdAt: string) => ({
  personId,
  declined: false,
  createdAt,
  statusUpdatedAt: null,
});

const remaining = (assignments: Parameters<typeof unreplacedDeclines>[0]) =>
  unreplacedDeclines(assignments).map(({ personId }) => personId);

describe(unreplacedDeclines, () => {
  it("keeps a decline when everyone else was there before it", () => {
    expect(
      remaining([declined("ana", NOV_5), serving("ben", NOV_1)])
    ).toStrictEqual(["ana"]);
  });

  it("counts one later person as covering only the oldest decline", () => {
    expect(
      remaining([
        declined("cara", NOV_6),
        declined("ana", NOV_5),
        serving("ben", NOV_9),
      ])
    ).toStrictEqual(["cara"]);
  });

  it("does not let someone added between two declines cover the later one", () => {
    expect(
      remaining([
        declined("ana", NOV_5),
        declined("cara", NOV_9),
        serving("ben", NOV_6),
      ])
    ).toStrictEqual(["cara"]);
  });

  it("drops the decline of someone who is back on the position", () => {
    expect(
      remaining([
        declined("ana", NOV_9),
        declined("cara", NOV_9),
        serving("ana", NOV_5),
      ])
    ).toStrictEqual(["cara"]);
  });

  it("keeps a decline whose date is missing", () => {
    expect(
      remaining([declined("ana", null), serving("ben", NOV_9)])
    ).toStrictEqual(["ana"]);
  });
});
