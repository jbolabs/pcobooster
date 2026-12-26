import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import {
  createBasicPlanningCenterServices,
  createPlanningCenterReadCaches,
} from "@pcobooster/api/planning-center/services/factory";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import {
  findPlanningCenterAddress,
  planningCenterAddresses,
} from "@pcobooster/api/testing/planning-center-addresses";
import { testPlanningCenterToken } from "@pcobooster/api/testing/server";
import { Cause, Effect, Exit } from "effect";
import { describe, expect, it } from "vitest";

type Services = ReturnType<typeof createBasicPlanningCenterServices>;
type Call = Effect.Effect<unknown, PlanningCenterError>;

/** One entry per method that asks Planning Center for something; a new method needs one. */
type Calls<Service> = {
  readonly [
    Name in keyof Service as Service[Name] extends (...input: never[]) => Call
      ? Name
      : never
  ]: (service: Service) => readonly Call[];
};

const access: Calls<Services["access"]> = {
  getServicesMe: (service) => [service.getServicesMe()],
  getTeamLeaders: (service) => [service.getTeamLeaders("1")],
  probePeopleDirectory: (service) => [service.probePeopleDirectory()],
};

const catalog: Calls<Services["catalog"]> = {
  getOrganization: (service) => [service.getOrganization()],
  getServiceTypes: (service) => [service.getServiceTypes()],
  getServiceTypesCached: (service) => [service.getServiceTypesCached()],
  getServiceTypeTeamPositionsWithTeams: (service) => [
    service.getServiceTypeTeamPositionsWithTeams("1"),
  ],
  getPlanNeededPositionsWithTeams: (service) => [
    service.getPlanNeededPositionsWithTeams("1", "2"),
  ],
  getServiceTypePlanNeededPositionsWithTeams: (service) => [
    service.getServiceTypePlanNeededPositionsWithTeams("1", "2"),
  ],
  createServiceTypePlanNeededPosition: (service) => [
    service.createServiceTypePlanNeededPosition("1", "2", {
      teamId: "3",
      positionId: "4",
      quantity: 2,
    }),
  ],
  updateServiceTypePlanNeededPositionQuantity: (service) => [
    service.updateServiceTypePlanNeededPositionQuantity("1", "2", "3", 4),
  ],
  deleteServiceTypePlanNeededPosition: (service) => [
    service.deleteServiceTypePlanNeededPosition("1", "2", "3"),
  ],
};

const onPlan = { serviceTypeId: "1", planId: "2", personId: "3" };
const onPerson = { personId: "3" };

const position = { serviceTypeId: "1", positionId: "2" };

const people: Calls<Services["people"]> = {
  getPerson: (service) => [service.getPerson("1")],
  searchPeopleByName: (service) => [service.searchPeopleByName("Avery")],
  getAllPeople: (service) => [service.getAllPeople()],
  getAllPeopleFromTeams: (service) => [service.getAllPeopleFromTeams()],
  getPersonBlockoutsPage: (service) => [service.getPersonBlockoutsPage("1", 0)],
  getPersonBlockouts: (service) => [service.getPersonBlockouts("1")],
  getPersonBlockoutDatesPage: (service) => [
    service.getPersonBlockoutDatesPage("1", "2", 0),
  ],
  getPersonBlockoutDates: (service) => [
    service.getPersonBlockoutDates("1", "2"),
  ],
  getPersonSchedulesAfter: (service) => [
    service.getPersonSchedulesAfter("1", "2026-05-01"),
    service.getPersonSchedulesAfter("1", "2026-05-01", 1, {
      includeDeclined: true,
      newestFirst: true,
    }),
  ],
  getPersonSchedulesFirstPages: (service) => [
    service.getPersonSchedulesFirstPages("1", "2026-05-01", 1),
  ],
  getPersonUpcomingSchedulesPage: (service) => [
    service.getPersonUpcomingSchedulesPage("1", "2026-05-01", 0),
  ],
  getPersonPlansPage: (service) => [
    service.getPersonPlansPage("1", "2026-05-01", 0),
  ],
  getPersonSchedulesPage: (service) => [
    service.getPersonSchedulesPage("1", "2026-05-01", 0),
  ],
  getPersonPlanPeople: (service) => [service.getPersonPlanPeople("1")],
  getPlanPlanTimesPage: (service) => [service.getPlanPlanTimesPage(onPlan, 0)],
  getPeopleForTeamPosition: (service) => [
    service.getPeopleForTeamPosition("1", "2"),
  ],
  getTeamPositions: (service) => [service.getTeamPositions("1")],
  getTeamPositionAssignments: (service) => [
    service.getTeamPositionAssignments("1"),
  ],
  getPlanTeamMembers: (service) => [service.getPlanTeamMembers("1", "2")],
  getPlanWindowRoster: (service) => [
    service.getPlanWindowRoster("1", "2", { settled: true }),
  ],
  getPersonTeamPositionAssignments: (service) => [
    service.getPersonTeamPositionAssignments("1"),
  ],
  addPersonPosition: (service) => [service.addPersonPosition("1", position)],
  updatePersonPosition: (service) => [
    service.updatePersonPosition("1", position, {
      schedulePreference: "Choose Weeks",
      preferredWeeks: [1, 3],
    }),
  ],
  removePersonPosition: (service) => [
    service.removePersonPosition("1", position),
  ],
  answerSchedule: (service) => [
    service.answerSchedule("1", "accept", undefined, onPlan),
    service.answerSchedule("1", "decline", "Away", onPlan),
  ],
  getPersonSignupsPage: (service) => [service.getPersonSignupsPage("1", 0)],
  getPersonSignupSheetsPage: (service) => [
    service.getPersonSignupSheetsPage("1", "2", 0),
  ],
  acceptSignupSheet: (service) => [service.acceptSignupSheet("1", "2", onPlan)],
  createPersonBlockout: (service) => [
    service.createPersonBlockout("1", {
      startsAt: "2026-05-01T07:00:00Z",
      endsAt: "2026-05-02T06:59:59Z",
      reason: "Away",
    }),
  ],
  deletePersonBlockout: (service) => [service.deletePersonBlockout("1", "2")],
  updatePlanPersonStatus: (service) => [
    service.updatePlanPersonStatus("1", "C", onPlan),
    service.updatePlanPersonStatus("1", "C", onPerson),
  ],
  movePlanPerson: (service) => [service.movePlanPerson("1", "Vocals", onPlan)],
  updatePlanPersonTimes: (service) => [
    service.updatePlanPersonTimes({
      ...onPlan,
      planPersonId: "4",
      planTimeIds: ["5"],
    }),
  ],
  deletePlanPerson: (service) => [
    service.deletePlanPerson("1", onPlan),
    service.deletePlanPerson("1", onPerson),
  ],
  createPlanPerson: (service) => [
    service.createPlanPerson("1", "2", "3", "4", "Vocals"),
  ],
};

const item = { serviceTypeId: "1", planId: "2", itemId: "3" };

const planItems: Calls<Services["planItems"]> = {
  getPlanItems: (service) => [service.getPlanItems("1", "2")],
  getPastOrder: (service) => [service.getPastOrder("1", "2")],
  getLiveItemTimes: (service) => [service.getLiveItemTimes("1", "2")],
  getPlanItem: (service) => [service.getPlanItem("1", "2", "3")],
  createPlanItem: (service) => [
    service.createPlanItem("1", "2", { title: "Welcome" }),
  ],
  updatePlanItem: (service) => [
    service.updatePlanItem("1", "2", "3", { length: 60 }),
  ],
  deletePlanItem: (service) => [service.deletePlanItem("1", "2", "3")],
  reorderPlanItems: (service) => [service.reorderPlanItems("1", "2", ["3"])],
  getNoteCategories: (service) => [service.getNoteCategories("1")],
  createItemNote: (service) => [service.createItemNote(item, "4", "Quietly")],
  updateItemNote: (service) => [service.updateItemNote(item, "4", "Loudly")],
  deleteItemNote: (service) => [service.deleteItemNote(item, "4")],
  createItemAssignment: (service) => [
    service.createItemAssignment(item, { kind: "person", id: "4" }),
  ],
  deleteItemAssignment: (service) => [service.deleteItemAssignment(item, "4")],
};

const plans: Calls<Services["plans"]> = {
  getPlansPage: (service) => [
    service.getPlansPage(
      "1",
      { filter: "before", before: "2026-05-01" },
      "-sort_date",
      5
    ),
  ],
  getPlansInDateRange: (service) => [
    service.getPlansInDateRange("1", "2026-05-01", "2026-05-08"),
  ],
  getPlanRangePage: (service) => [
    service.getPlanRangePage("1", "2026-05-01", "plan_times", 0),
  ],
  getPlansWithIncludedInDateRange: (service) => [
    service.getPlansWithIncludedInDateRange("1", "2026-05-01", "2026-05-08"),
  ],
  getPlanHistoryPage: (service) => [service.getPlanHistoryPage("1", 0)],
  getPlanTemplates: (service) => [service.getPlanTemplates("1")],
  createPlan: (service) => [service.createPlan("1", "2026-05-01")],
  updatePlan: (service) => [service.updatePlan("1", "2", { title: "Easter" })],
  getPlanNotes: (service) => [service.getPlanNotes("1", "2")],
  getPlanTimes: (service) => [service.getPlanTimes("1", "2")],
  updatePlanTime: (service) => [
    service.updatePlanTime("1", "2", "3", { name: "Rehearsal" }),
  ],
  createPlanTime: (service) => [
    service.createPlanTime("1", "2", { name: "Rehearsal" }),
  ],
  deletePlanTime: (service) => [service.deletePlanTime("1", "2", "3")],
  getPlanForServiceTypeWithSeries: (service) => [
    service.getPlanForServiceTypeWithSeries("1", "2"),
  ],
  getPlanAttachmentsPage: (service) => [
    service.getPlanAttachmentsPage("1", "2", 0),
  ],
  getPlanAttachment: (service) => [service.getPlanAttachment("1", "2", "3")],
  openPlanAttachment: (service) => [
    service.openPlanAttachment("1", "2", "3", false),
    service.openPlanAttachment("1", "2", "3", true),
  ],
};

const songs: Calls<Services["songs"]> = {
  createKey: (service) => [service.createKey("1", "2", {})],
  updateKey: (service) => [service.updateKey("1", "2", "3", {})],
  getSongsCatalogCached: (service) => [service.getSongsCatalogCached("1")],
  getSong: (service) => [service.getSong("1")],
  getSongArrangementsWithKeys: (service) => [
    service.getSongArrangementsWithKeys("1"),
  ],
  getSongArrangementsForEditing: (service) => [
    service.getSongArrangementsForEditing("1"),
  ],
  getArrangement: (service) => [service.getArrangement("1", "2")],
  updateArrangement: (service) => [service.updateArrangement("1", "2", {})],
  createArrangement: (service) => [service.createArrangement("1", {})],
  updateSong: (service) => [service.updateSong("1", { title: "Still Waters" })],
  createSong: (service) => [service.createSong({ title: "Still Waters" })],
  // Callers build the address: files hang off a song, an arrangement, or one of its keys.
  getAttachmentsPage: (service) => [
    service.getAttachmentsPage("/services/v2/songs/1/attachments"),
    service.getAttachmentsPage(
      "/services/v2/songs/1/arrangements/2/attachments"
    ),
    service.getAttachmentsPage(
      "/services/v2/songs/1/arrangements/2/keys/3/attachments"
    ),
  ],
  createAttachment: (service) => [
    service.createAttachment(
      "/services/v2/songs/1/arrangements/2/attachments",
      new File(["%PDF-"], "Lead sheet.pdf")
    ),
    service.createAttachment(
      "/services/v2/songs/1/arrangements/2/keys/3/attachments",
      new File(["%PDF-"], "Lead sheet.pdf")
    ),
  ],
  createLink: (service) => [
    service.createLink("/services/v2/songs/1/arrangements/2/attachments", {
      url: "https://example.com/a",
      name: "Demo",
    }),
  ],
  deleteAttachment: (service) => [
    service.deleteAttachment(
      "/services/v2/songs/1/arrangements/2/attachments/4"
    ),
    service.deleteAttachment(
      "/services/v2/songs/1/arrangements/2/keys/3/attachments/4"
    ),
  ],
  openChartAttachment: (service) => [
    service.openChartAttachment("/services/v2/songs/1/attachments/4"),
    service.openChartAttachment(
      "/services/v2/songs/1/arrangements/2/attachments/lyric_chart-2"
    ),
    service.openChartAttachment(
      "/services/v2/songs/1/arrangements/2/keys/3/attachments/chord_chart-3--"
    ),
  ],
  getSongSchedules: (service) => [service.getSongSchedules("1", "2026-05-01")],
  getLastSongSchedule: (service) => [
    service.getLastSongSchedule("1", "2026-05-01"),
  ],
  getSongLastScheduledItem: (service) => [
    service.getSongLastScheduledItem("1", "2"),
  ],
};

const callsOf = <Service>(
  service: Service,
  calls: Readonly<Record<string, (service: Service) => readonly Call[]>>
): { readonly name: string; readonly call: Call }[] =>
  Object.entries(calls).flatMap(([name, make]) =>
    make(service).map((call) => ({ name, call }))
  );

describe("the addresses the services ask Planning Center for", () => {
  it("are all ones it has, with parameters it takes, and are the whole list", async () => {
    const sent = new Set<string>();
    const services = createBasicPlanningCenterServices(
      testPlanningCenterToken,
      "America/Los_Angeles",
      httpClientFor(async (input, init) => {
        const { method, url } = new Request(input, init);
        const address = findPlanningCenterAddress(
          method,
          new URL(url).pathname
        );
        sent.add(`${method} ${address?.path}`);
        if (address?.path === "/v2/files") {
          return Response.json({
            data: [{ type: "File", id: "us1-1620", attributes: {} }],
          });
        }
        return await Promise.resolve(
          Response.json({ errors: [{ title: "Not found" }] }, { status: 404 })
        );
      }),
      createPlanningCenterReadCaches(null)
    );
    const refused: string[] = [];
    for (const { name, call } of [
      ...callsOf(services.access, access),
      ...callsOf(services.catalog, catalog),
      ...callsOf(services.people, people),
      ...callsOf(services.planItems, planItems),
      ...callsOf(services.plans, plans),
      ...callsOf(services.songs, songs),
    ]) {
      // eslint-disable-next-line no-await-in-loop -- Services share caches, so in order.
      const exit = await Effect.runPromiseExit(call);
      if (Exit.isFailure(exit) && Exit.hasDies(exit)) {
        refused.push(`${name}: ${Cause.pretty(exit.cause)}`);
      }
    }
    expect(refused).toStrictEqual([]);
    expect(
      planningCenterAddresses.flatMap(({ method, path }) =>
        sent.has(`${method} ${path}`) ? [] : [`${method} ${path}`]
      )
    ).toStrictEqual([
      // Read outside the services, when development signs in with a token.
      "GET /people/v2/me",
    ]);
  });
});
