import { peopleSearchResultSchema } from "@pcobooster/contracts/http/people-schemas";
import type { PeopleSearchResult } from "@pcobooster/contracts/http/people-schemas";
import { mutableArray } from "@pcobooster/contracts/http/schema";

import { createSavedAnswerCache } from "@/lib/saved-answer-cache";
import type { SavedAnswer } from "@/lib/stored-json";

const MIN_QUERY_LENGTH = 2;
const SEARCHES_KEPT = 50;

const searches = createSavedAnswerCache(
  "people-search-v1",
  mutableArray(peopleSearchResultSchema),
  { limit: SEARCHES_KEPT }
);

export const normalizePeopleSearchQuery = (query: string): string =>
  query.trim().toLowerCase();

export const readCachedPeopleSearch = (
  query: string
): SavedAnswer<PeopleSearchResult[]> | undefined => {
  const normalizedQuery = normalizePeopleSearchQuery(query);
  return normalizedQuery.length < MIN_QUERY_LENGTH
    ? undefined
    : searches.read(normalizedQuery);
};

export const writeCachedPeopleSearch = (
  query: string,
  results: PeopleSearchResult[]
): void => {
  const normalizedQuery = normalizePeopleSearchQuery(query);
  if (normalizedQuery.length >= MIN_QUERY_LENGTH) {
    searches.write(normalizedQuery, results);
  }
};
