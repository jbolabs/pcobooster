import { getSingleRelationshipId } from "@pcobooster/api/modules/planning-center/plan-items-shared";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterCatalogService } from "@pcobooster/api/planning-center/services/catalog-service";
import type { PlanningCenterPlansService } from "@pcobooster/api/planning-center/services/plans-service";
import type {
  PlanInput,
  PlanNoteCategory,
} from "@pcobooster/contracts/http/catalog";
import { isNumber, isString } from "@pcobooster/planning-center-models/json";
import type { JsonValue } from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

export interface PlanNotesDependencies {
  readonly plansService: Pick<PlanningCenterPlansService, "getPlanNotes">;
  readonly catalogService: Pick<
    PlanningCenterCatalogService,
    "getServiceTypeTeamPositionsWithTeams"
  >;
}

/** Stands in for a team whose name isn't in the service type's teams, so it is never dropped. */
const UNNAMED_TEAM = "Another team";

const trimmed = (value: JsonValue | undefined): string =>
  isString(value) ? value.trim() : "";

const teamIdsOf = (note: PCResource): string[] => {
  const teams = note.relationships?.teams?.data;
  return Array.isArray(teams) ? teams.map(({ id }) => id) : [];
};

const teamNamesOf = (
  note: PCResource,
  namesById: ReadonlyMap<string, string>
): string[] =>
  [
    ...new Set(teamIdsOf(note).map((id) => namesById.get(id) ?? UNNAMED_TEAM)),
  ].toSorted((a, b) => a.localeCompare(b));

const groupByCategory = (
  notes: readonly PCResource[],
  categories: readonly PCResource[],
  teamNamesById: ReadonlyMap<string, string>
): PlanNoteCategory[] => {
  const sequences = new Map(
    categories.map(({ id, attributes }) => [id, attributes.sequence])
  );
  const sequenceOf = ({ id }: PlanNoteCategory): number => {
    const sequence = sequences.get(id);
    return isNumber(sequence) ? sequence : Number.MAX_SAFE_INTEGER;
  };
  const groups = new Map<string, PlanNoteCategory>();
  for (const note of notes) {
    const name = trimmed(note.attributes.category_name);
    const id =
      getSingleRelationshipId(note.relationships?.plan_note_category) ?? name;
    const group = groups.get(id) ?? { id, name, notes: [] };
    group.notes.push({
      id: note.id,
      content: trimmed(note.attributes.content),
      teams: teamNamesOf(note, teamNamesById),
    });
    groups.set(id, group);
  }
  return [...groups.values()].toSorted(
    (a, b) => sequenceOf(a) - sequenceOf(b) || a.name.localeCompare(b.name)
  );
};

/** The plan's own notes by category. Planning Center gives their teams as ids, named here. */
export const getPlanNotes = (
  { serviceTypeId, planId }: PlanInput,
  { plansService, catalogService }: PlanNotesDependencies
): Effect.Effect<PlanNoteCategory[], PlanningCenterError> =>
  Effect.gen(function* readPlanNotes() {
    const { data, included } = yield* plansService.getPlanNotes(
      serviceTypeId,
      planId
    );
    const notes = data.filter(
      ({ attributes }) => trimmed(attributes.content) !== ""
    );
    const { included: teams } = notes.some((note) => teamIdsOf(note).length > 0)
      ? yield* catalogService.getServiceTypeTeamPositionsWithTeams(
          serviceTypeId
        )
      : { included: [] };
    return groupByCategory(
      notes,
      included,
      new Map(
        teams.flatMap(({ id, type, attributes }) => {
          const name = trimmed(attributes.name);
          return type === "Team" && name !== "" ? [[id, name] as const] : [];
        })
      )
    );
  });
