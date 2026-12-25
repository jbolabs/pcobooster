/** The coming weeks of one service type, person by person. */
export const weeksHref = (serviceTypeId: string): string =>
  `/services/weeks?serviceTypeId=${encodeURIComponent(serviceTypeId)}`;

/** Test ids for UI automation. */
export const weeksTestIds = {
  link: "weeks-link",
  screen: "weeks",
  person: (teamId: string, personId: string) => `weeks-${teamId}-${personId}`,
  line: (planPersonId: string) => `weeks-line-${planPersonId}`,
} as const;
