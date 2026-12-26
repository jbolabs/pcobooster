/** One place in an order of sections. Sections repeat, so each place has its own id. */
export interface SectionPlace {
  readonly id: string;
  readonly label: string;
}

export const sectionPlace = (label: string): SectionPlace => ({
  id: crypto.randomUUID(),
  label,
});

export const placeLabels = (places: readonly SectionPlace[]): string[] =>
  places.map(({ label }) => label);
