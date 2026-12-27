import { PLAN_FILE_SAMPLES } from "@pcobooster/contracts/http/plan-files.fixture";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { createElement } from "react";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PlanOverviewTab } from "@/components/schedule/plan-overview-tab";
import { queryKeys } from "@/lib/query-keys";

const createClient = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  });
  client.setQueryData(queryKeys.organizationTimeZone(), {
    timeZone: "America/Los_Angeles",
  });
  return client;
};

const loadedQuery = <T>(data: T) => {
  const client = createClient();
  const queryKey = ["loaded"];
  client.setQueryData(queryKey, data);
  return new QueryObserver<T>(client, {
    queryKey,
    enabled: false,
  }).getCurrentResult();
};

const failedQuery = async <T>(
  client: QueryClient,
  queryKey: readonly unknown[],
  data?: T
) => {
  const options = {
    queryKey,
    queryFn: async (): Promise<T> =>
      await Promise.reject(new Error("Planning Center request failed.")),
  };
  if (data !== undefined) {
    client.setQueryData(queryKey, data);
  }
  await expect(client.query(options)).rejects.toThrow(
    "Planning Center request failed."
  );
  return new QueryObserver(client, options).getCurrentResult();
};

const renderOverview = async (
  client: QueryClient,
  props: Partial<ComponentProps<typeof PlanOverviewTab>> = {}
) => {
  const routeTree = createRootRoute({
    component: () =>
      createElement(PlanOverviewTab, {
        serviceTypeId: "service",
        planId: "plan",
        selectedPlan: null,
        teamPositionsQuery: loadedQuery<TeamPositionGroup[]>([]),
        teamPositionGroups:
          props.teamPositionsQuery === undefined
            ? []
            : props.teamPositionsQuery.data,
        planTimesQuery: loadedQuery<PlanTime[]>([]),
        conflicts: { byPersonId: new Map(), status: "checked" },
        getSlotIntentProps: () => ({
          onPointerEnter: () => {},
          onPointerLeave: () => {},
          onFocus: () => {},
          onBlur: () => {},
        }),
        ...props,
      }),
  });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(RouterProvider, { router })
    )
  ).replaceAll("&#x27;", "'");
};

describe("plan Overview failed reads", () => {
  it("replaces a failed songs skeleton with an error and retry, while keeping loaded sections", async () => {
    const client = createClient();
    await failedQuery<PlanItem[]>(
      client,
      queryKeys.planItems("service", "plan")
    );
    const markup = await renderOverview(client);
    expect(markup).toContain("Couldn’t load songs");
    expect(markup).toContain("Try again");
    expect(markup).not.toContain('data-slot="skeleton"');
    expect(markup).toContain("No times yet.");
    expect(markup).toContain("Couldn’t check everything");
  });

  it("stops the People and Times skeletons when those reads fail", async () => {
    const client = createClient();
    client.setQueryData(queryKeys.planItems("service", "plan"), []);
    const markup = await renderOverview(client, {
      teamPositionsQuery: await failedQuery<TeamPositionGroup[]>(
        createClient(),
        ["people"]
      ),
      planTimesQuery: await failedQuery<PlanTime[]>(createClient(), ["times"]),
    });
    expect(markup).toContain("Couldn’t load people");
    expect(markup).toContain("Couldn’t load times");
    expect(markup).not.toContain('data-slot="skeleton"');
    expect(markup).toContain("No songs yet.");
    expect(markup).not.toContain(">Ready<");
  });

  it("keeps cached data after a failed refresh, with an incomplete readiness notice", async () => {
    const client = createClient();
    await failedQuery<PlanItem[]>(
      client,
      queryKeys.planItems("service", "plan"),
      []
    );
    const markup = await renderOverview(client);
    expect(markup).toContain("Couldn’t load songs");
    expect(markup).toContain("No songs yet.");
    expect(markup).toContain("Couldn’t check everything");
    expect(markup).not.toContain('data-slot="skeleton"');
  });

  it("still shows skeletons for genuinely pending reads", async () => {
    const markup = await renderOverview(createClient());
    expect(markup).toContain('data-slot="skeleton"');
    expect(markup).not.toContain("Couldn’t load songs");
  });

  it("returns to loaded content after retry succeeds", async () => {
    const client = createClient();
    const queryKey = queryKeys.planItems("service", "plan");
    let failing = true;
    const queryFn = async (): Promise<PlanItem[]> => {
      if (failing) {
        return await Promise.reject(
          new Error("Planning Center request failed.")
        );
      }
      return [];
    };
    await expect(client.query({ queryKey, queryFn })).rejects.toThrow(
      "Planning Center request failed."
    );
    await expect(renderOverview(client)).resolves.toContain(
      "Couldn’t load songs"
    );
    failing = false;
    await new QueryObserver(client, { queryKey, queryFn }).refetch();
    const markup = await renderOverview(client);
    expect(markup).not.toContain("Couldn’t load songs");
    expect(markup).not.toMatch(
      /Couldn’t check everything|data-slot="skeleton"/u
    );
    expect(markup).toContain("No songs yet.");
  });
});

const song = (id: string, title: string): PlanItem => ({
  id,
  title,
  itemType: "song",
  sequence: 1,
  servicePosition: "during",
  length: 300,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: { id: "key", name: "", startingKey: "G", endingKey: "G" },
  layout: null,
});

/** A page whose one file belongs to song "a"; more pages follow when it has a next offset. */
const pageOfFiles = (nextOffset: number | null) => ({
  pages: [
    {
      files: [
        { ...PLAN_FILE_SAMPLES[0].file, ownerType: "Item", ownerId: "a" },
      ],
      nextOffset,
    },
  ],
  pageParams: [0],
});

const openPosition = (id: string, name: string, neededCount: number) => ({
  id,
  name,
  teamId: "band",
  source: "team_position" as const,
  neededCount,
});

describe("plan Overview when everything else is ready", () => {
  const readyPlan = {
    teamPositionsQuery: loadedQuery<TeamPositionGroup[]>([
      {
        teamId: "band",
        teamName: "Band",
        positions: [
          {
            id: "keys",
            name: "Keys",
            teamId: "band",
            source: "team_position",
            filledConfirmedCount: 1,
          },
        ],
      },
    ]),
    planTimesQuery: loadedQuery<PlanTime[]>([
      {
        id: "service",
        name: "Service",
        startsAt: new Date("2027-01-03T17:00:00Z"),
        endsAt: null,
        timeType: "service",
        teamReminders: null,
        assignedTeamIds: [],
        assignedPositionIds: [],
        splitTeamRehearsalAssignmentIds: [],
      },
    ]),
  };
  const render = async (
    conflicts: ComponentProps<typeof PlanOverviewTab>["conflicts"]
  ) => {
    const client = createClient();
    client.setQueryData<PlanItem[]>(queryKeys.planItems("service", "plan"), [
      song("song", "Kindle"),
    ]);
    return await renderOverview(client, { ...readyPlan, conflicts });
  };

  it("names the positions a team still needs, three at most", async () => {
    const band = async (...positions: ReturnType<typeof openPosition>[]) =>
      await renderOverview(createClient(), {
        teamPositionsQuery: loadedQuery<TeamPositionGroup[]>([
          { teamId: "band", teamName: "Band", positions },
        ]),
      });
    await expect(
      band(openPosition("keys", "Keys", 1), openPosition("drums", "Drums", 2))
    ).resolves.toContain("Needs Keys, Drums (2)<");
    await expect(
      band(
        openPosition("keys", "Keys", 1),
        openPosition("drums", "Drums", 1),
        openPosition("bass", "Bass", 1),
        openPosition("guitar", "Guitar", 1)
      )
    ).resolves.toContain("Needs Keys, Drums, Bass and 1 more<");
  });

  it("says Ready only once everyone has been checked", async () => {
    const nobody = new Map();
    await expect(
      render({ byPersonId: nobody, status: "checked" })
    ).resolves.toContain("Ready<");
    await expect(
      render({ byPersonId: nobody, status: "checking" })
    ).resolves.not.toContain("Ready<");
    await expect(
      render({ byPersonId: nobody, status: "failed" })
    ).resolves.toContain("Couldn’t check everything");
  });

  it("says which song has no files, once they have all been read", async () => {
    vi.useFakeTimers({
      now: new Date("2027-01-01T18:00:00Z"),
      toFake: ["Date"],
    });
    const client = createClient();
    client.setQueryData<PlanItem[]>(queryKeys.planItems("service", "plan"), [
      song("a", "Kindle"),
      song("b", "Quiet Harbor"),
    ]);
    const renderUpcoming = async () =>
      await renderOverview(client, {
        ...readyPlan,
        selectedPlan: {
          id: "plan",
          title: "January 3",
          createdAt: new Date("2026-12-01T18:00:00Z"),
          sortDate: new Date("2027-01-03T17:00:00Z"),
        },
      });
    client.setQueryData(
      queryKeys.planFiles("service", "plan"),
      pageOfFiles(100)
    );
    const reading = await renderUpcoming();
    expect(reading).not.toMatch(/No files|Ready</u);
    client.setQueryData(
      queryKeys.planFiles("service", "plan"),
      pageOfFiles(null)
    );
    const read = await renderUpcoming();
    expect(read).toContain("1 song has no files");
    expect(read).toMatch(/Quiet Harbor.*No files/u);
    vi.useRealTimers();
  });

  it("counts the people found so far", async () => {
    const markup = await render({
      byPersonId: new Map([["ben", { away: { hours: null }, sameTime: [] }]]),
      status: "checking",
    });
    expect(markup).toContain("1 person may not make it");
    expect(markup).toContain("1 thing left to do");
  });
});
