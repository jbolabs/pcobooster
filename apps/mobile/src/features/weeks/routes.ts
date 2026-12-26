/** The coming weeks of one service type, person by person. */
export const weeksHref = (serviceTypeId: string): string =>
  `/services/weeks?serviceTypeId=${encodeURIComponent(serviceTypeId)}`;

/** Who hasn’t responded over those weeks. */
export const unansweredHref = (serviceTypeId: string): string =>
  `/services/unanswered?serviceTypeId=${encodeURIComponent(serviceTypeId)}`;

/** Test ids for UI automation. */
export const weeksTestIds = {
  link: "weeks-link",
  screen: "weeks",
  unansweredLink: "weeks-unanswered-link",
  unanswered: "weeks-unanswered",
  request: (planPersonId: string) => `weeks-request-${planPersonId}`,
  person: (teamId: string, personId: string) => `weeks-${teamId}-${personId}`,
  line: (planPersonId: string) => `weeks-line-${planPersonId}`,
} as const;
