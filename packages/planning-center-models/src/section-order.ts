/** Choosing the order of a song's sections for one plan, such as leaving out the bridge. */
import {
  parseChartLines,
  sectionName,
} from "@pcobooster/planning-center-models/chord-chart-lines";

/** What a song can have beyond the sections it is known to, as Planning Center names them. */
const COMMON_SECTIONS = [
  "Intro",
  "Verse 1",
  "PreChorus",
  "Chorus",
  "Bridge",
  "Instrumental",
  "Tag",
  "Outro",
  "Ending",
];

/** `Chorus` and `Chorus 1` are the same section to Planning Center. */
const sectionId = (label: string): string => {
  const section = sectionName(label);
  return section === null
    ? label.trim().toLowerCase()
    : `${section.name} ${String(section.number ?? 1)}`;
};

/** "VERSE 1 (x2)" as an order writes it: "Verse 1". Null when it names no section. */
const headingLabel = (heading: string): string | null => {
  const section = sectionName(heading);
  if (section === null) {
    return null;
  }
  const name = `${section.name.charAt(0).toUpperCase()}${section.name.slice(1)}`;
  return section.number === null ? name : `${name} ${String(section.number)}`;
};

const chartLabels = (chordChart: string): string[] =>
  parseChartLines(chordChart).flatMap((line) => {
    const label = line.kind === "heading" ? headingLabel(line.text) : null;
    return label === null ? [] : [label];
  });

/**
 * The sections to add to a song's order, each once: those its usual order and its chart have,
 * then the common ones it has none of.
 */
export const sectionChoices = (
  usual: readonly string[],
  chordChart: string
): string[] => {
  const choices = new Map<string, string>();
  const names = new Set<string>();
  for (const label of [...usual, ...chartLabels(chordChart)]) {
    const id = sectionId(label);
    if (!choices.has(id)) {
      choices.set(id, label);
    }
    names.add(sectionName(label)?.name ?? id);
  }
  const others = COMMON_SECTIONS.filter(
    (label) => !names.has(sectionName(label)?.name ?? "")
  );
  return [...choices.values(), ...others];
};

export const isSameSectionOrder = (
  left: readonly string[],
  right: readonly string[]
): boolean =>
  left.length === right.length &&
  left.every((label, index) => sectionId(label) === sectionId(right[index]));

/**
 * What a plan keeps for a chosen order: nothing when it is the song's usual one, so the plan
 * goes on following the song.
 */
export const ownSectionOrder = (
  chosen: readonly string[],
  usual: readonly string[]
): readonly string[] => (isSameSectionOrder(chosen, usual) ? [] : chosen);
