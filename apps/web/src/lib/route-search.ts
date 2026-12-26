import { Schema, SchemaGetter } from "effect";

/**
 * Search params the product routes read. Values arrive as strings (`lib/search-params.ts`);
 * a repeated key arrives as an array. Only a single value is honored: repeated values are
 * ambiguous and read as absent rather than failing the page.
 */
const singleOfRepeated = Schema.Array(Schema.String).pipe(
  Schema.decodeTo(Schema.UndefinedOr(Schema.String), {
    decode: SchemaGetter.transform((values: readonly string[]) =>
      values.length === 1 ? values[0] : undefined
    ),
    encode: SchemaGetter.transform((value: string | undefined) =>
      value === undefined ? [] : [value]
    ),
  })
);
const optionalParam = Schema.optional(
  Schema.Union([Schema.String, singleOfRepeated])
);

/** A route's search params, validated by TanStack Router through Standard Schema. */
const routeSearch = <
  const Fields extends Readonly<Record<string, typeof optionalParam>>,
>(
  fields: Fields
) => Schema.toStandardSchemaV1(Schema.Struct(fields));

/** `/auth`: where to go after sign-in, a Better Auth OAuth error code, and how a session ended. */
export const authSearchSchema = routeSearch({
  next: optionalParam,
  error: optionalParam,
  ended: optionalParam,
});

/** `/connect`: the assistant asking to connect and where it takes the person afterwards. */
export const connectSearchSchema = routeSearch({
  client_id: optionalParam,
  redirect_uri: optionalParam,
});

/**
 * Plan workspace views: the selected team position slot, the item Practice shows, and whether Lineup
 * lists only the people to chase (`unanswered` or `conflicts`; the page reads others as absent).
 */
export const planWorkspaceSearchSchema = routeSearch({
  teamId: optionalParam,
  positionId: optionalParam,
  item: optionalParam,
  show: optionalParam,
});

/** Which people Lineup lists on their own. */
export type PeopleToCheck = "unanswered" | "conflicts";

export const peopleToCheckOf = (
  show: string | undefined
): PeopleToCheck | null =>
  show === "unanswered" || show === "conflicts" ? show : null;

/**
 * People dashboard: the view (`coverage` or `month`; Health when absent) and the team scope (`all`, `mine`,
 * or `team:<id>`; the viewer's default when absent). The page reads unknown values as absent.
 */
export const peopleSearchSchema = routeSearch({
  view: optionalParam,
  scope: optionalParam,
});

/** Person detail: the calendar month, `YYYY-MM`; the API validates it. */
export const personSearchSchema = routeSearch({
  month: optionalParam,
});

/**
 * Weeks: whether rows are positions, the default, or `people`, and the day the weeks start from,
 * the next ones when absent.
 */
export const weeksSearchSchema = routeSearch({
  view: optionalParam,
  from: optionalParam,
});

/**
 * Songs: the view (`sets`; the library when absent), which songs the library lists and their
 * order, and the service type whose sets show. Unknown values fall back.
 */
export const songsSearchSchema = routeSearch({
  view: optionalParam,
  type: optionalParam,
  show: optionalParam,
  sort: optionalParam,
});

/**
 * A song's page and its chart: the arrangement and key shown. Unknown ids fall back to the first
 * active arrangement and its first key, and the page replaces the URL to say so.
 */
export const songSearchSchema = routeSearch({
  arrangement: optionalParam,
  key: optionalParam,
});
