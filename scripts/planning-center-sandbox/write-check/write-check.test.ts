import { procedureRoutes } from "@pcobooster/contracts/http/api";
import { describe, expect, it } from "vitest";

import { LOCAL_WORKER_TEST_TIMEOUT_MS } from "../../testing/miniflare";
import type { Attributes } from "../api";
import { makeGuard } from "./guard";
import { runWriteCheck } from "./run";
import type { Outcome } from "./run";
import { makeStandIn, standInViewer } from "./stand-in";

const ignoreReport = (): void => undefined;

const rehearse = async (behavior?: Parameters<typeof makeStandIn>[0]) => {
  const church = makeStandIn(behavior);
  const check = await runWriteCheck({
    credentials: { applicationId: "stand-in", secret: "stand-in" },
    viewerCredentials: standInViewer,
    transport: church.fetch,
    spacingMs: 0,
    pause: async () => {
      church.turnOnSignups();
      await Promise.resolve();
    },
    report: ignoreReport,
  });
  return { ...check, church };
};

const named = (outcomes: readonly Outcome[], name: string) =>
  outcomes.find((outcome) => outcome.name === name)?.result;

describe("write check", () => {
  it(
    "makes every change pcobooster can make, then leaves the church as it was",
    async () => {
      const { outcomes, called } = await rehearse();
      expect(
        outcomes.filter(({ result }) => result.kind === "failed")
      ).toStrictEqual([]);
      expect(outcomes.at(-1)).toStrictEqual({
        name: "Leave the church as it was",
        result: { kind: "passed" },
      });
      // A new write that changes Planning Center needs a step in `steps.ts`.
      expect(
        procedureRoutes.flatMap(({ tag, kind, planningCenter }) =>
          kind === "write" && planningCenter && !called.has(tag) ? [tag] : []
        )
      ).toStrictEqual([]);
    },
    LOCAL_WORKER_TEST_TIMEOUT_MS
  );

  it(
    "answers as Planning Center did on the sandbox",
    async () => {
      const { outcomes } = await rehearse();
      expect(
        named(outcomes, "Does unscheduling someone reopen their spot?")
      ).toStrictEqual({
        kind: "answered",
        answer: "Yes. Open Keys spots: 1, 0 once scheduled, 1 once removed.",
      });
      expect(
        named(
          outcomes,
          "Can someone move to another position on the same plan?"
        )
      ).toStrictEqual({
        kind: "answered",
        answer:
          "Now on Guitar, keeping their answer (U). Open Guitar spots went from 1 to 0.",
      });
      const signUp = named(
        outcomes,
        "Can a volunteer take an open spot? (PR 541)"
      );
      // The plan's day follows today's date.
      expect(signUp?.kind === "answered" ? signUp.answer : signUp).toMatch(
        /^Yes, as C \(organization 524200, times listed, sort_date \d{4}-\d{2}-\d{2}T10:00:00Z\)\.$/u
      );
      expect(
        named(outcomes, "What can a Scheduled Viewer read?")
      ).toStrictEqual({
        kind: "answered",
        answer:
          "a song on their plan: yes (200); its chart: yes (200); its chart read with the plan’s items: yes (200); a song on no plan of theirs: no (403); the Songs list: no (403); other people in the People list: no (403)",
      });
    },
    LOCAL_WORKER_TEST_TIMEOUT_MS
  );

  it(
    "fails a write Planning Center accepts but ignores, and still cleans up",
    async () => {
      const { outcomes } = await rehearse({
        ignoredWrite: "/item_notes/",
      });
      expect(
        named(outcomes, "Write, change and clear a team note")
      ).toStrictEqual({
        kind: "failed",
        why: 'Notes: expected ["Loud start"], Planning Center has ["Quiet start"]',
      });
      expect(outcomes.at(-1)?.result.kind).toBe("passed");
    },
    LOCAL_WORKER_TEST_TIMEOUT_MS
  );

  it(
    "changes nothing when the credential is for another church",
    async () => {
      const church = makeStandIn({
        organizationId: "42167",
      });
      await expect(
        runWriteCheck({
          credentials: { applicationId: "church", secret: "church" },
          viewerCredentials: null,
          transport: church.fetch,
          spacingMs: 0,
          pause: null,
          report: ignoreReport,
        })
      ).rejects.toThrow("does not match the pinned test organization");
      expect(church.writes).toStrictEqual([]);
    },
    LOCAL_WORKER_TEST_TIMEOUT_MS
  );
});

const setupGuard = () => {
  const church = makeStandIn();
  const guard = makeGuard({
    serviceTypeIds: () => ["1700001"],
    personIds: ["203771585"],
    transport: church.fetch,
    spacingMs: 0,
  });
  const send = async (
    method: string,
    path: string,
    attributes: Attributes = {}
  ) =>
    await guard.fetch(
      `https://api.planningcenteronline.com/services/v2/${path}`,
      {
        method,
        body: JSON.stringify({ data: { attributes } }),
      }
    );
  return { church, guard, send };
};

const VOCALS =
  "service_types/1700001/team_positions/1/person_team_position_assignments";

describe("write guard", () => {
  it.each([
    ["PATCH", "service_types/1700001/plans/9000001"],
    ["DELETE", "service_types/1700001/plans/9000001"],
    ["POST", "service_types/1700001/plans/9000001/items"],
    ["PATCH", "service_types/1700001/plan_times/9000002"],
    ["DELETE", "songs/5"],
    ["DELETE", "people/203771585/blockouts/5"],
    ["POST", "people/203771585/schedules/5/accept"],
    ["PATCH", "people/203771585"],
    ["POST", "service_types"],
    ["POST", "people/1/blockouts"],
    ["DELETE", `${VOCALS}/5`],
    ["POST", VOCALS],
  ])("refuses %s %s, which this run did not make", async (method, path) => {
    const { church, send } = setupGuard();
    await expect(send(method, path)).rejects.toThrow(
      "it is not a record this check made"
    );
    expect(church.writes).toStrictEqual([]);
  });

  it("refuses a new plan that would schedule people", async () => {
    const { church, send } = setupGuard();
    await expect(
      send("POST", "service_types/1700001/create_plans", {
        count: 1,
        copy_people: true,
      })
    ).rejects.toThrow("Refusing POST");
    expect(church.writes).toStrictEqual([]);
  });

  it("lets a run change the plan it made, but schedule only sandbox people", async () => {
    const { church, guard, send } = setupGuard();
    await send("POST", "service_types/1700001/create_plans", {
      count: 1,
      base_date: "2027-04-01",
      copy_people: false,
    });
    const [plan] = guard.owned("plan");
    const members = `service_types/1700001/plans/${plan}/team_members`;
    await send("POST", members, { person_id: "203771585" });
    await expect(send("POST", members, { person_id: "1" })).rejects.toThrow(
      "Refusing POST"
    );
    expect(church.writes).toStrictEqual([
      "POST /services/v2/service_types/1700001/create_plans",
      `POST /services/v2/${members}`,
    ]);
  });

  it("gives a position only to sandbox people, and removes only that one", async () => {
    const { church, guard, send } = setupGuard();
    await expect(send("POST", VOCALS, { person_id: "1" })).rejects.toThrow(
      "Refusing POST"
    );
    await send("POST", VOCALS, { person_id: "203771585" });
    const [assignment] = guard.owned("positionAssignment");
    await send("DELETE", `${VOCALS}/${assignment}`);
    expect(church.writes).toStrictEqual([
      `POST /services/v2/${VOCALS}`,
      `DELETE /services/v2/${VOCALS}/${assignment}`,
    ]);
  });

  it("refuses anything but Planning Center", async () => {
    const { guard } = setupGuard();
    await expect(guard.fetch("https://example.com/")).rejects.toThrow(
      "Refusing a request to https://example.com"
    );
  });
});
