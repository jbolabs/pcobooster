import type { PlanNoteCategory } from "@pcobooster/contracts/http/catalog";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { briefStartLabel } from "@pcobooster/planning-center-models/plan-brief";
import type {
  BriefItem,
  BriefPosition,
  BriefTeam,
  BriefTime,
} from "@pcobooster/planning-center-models/plan-brief";
import {
  formatDuration,
  formatTimeOfDay,
} from "@pcobooster/planning-center-models/plan-overview";
import { rehearseReasons } from "@pcobooster/planning-center-models/rehearse-first";
import type { Rehearsal } from "@pcobooster/planning-center-models/rehearse-first";
import { newToEverySongLabel } from "@pcobooster/planning-center-models/song-newcomers";

import { displayKey } from "../../../lib/song-keys";

/** A plan's brief, ready to show or to print. */
export interface Brief {
  readonly title: string;
  /** "Sun, Dec 28 · Sunday Gathering". */
  readonly detail: string;
  /** Which service the order's clock follows, when there are several. */
  readonly clock: string | null;
  readonly times: readonly BriefTime[];
  readonly order: readonly BriefItem[];
  /** Null when they couldn’t be read, which the paper says, so it never looks like none. */
  readonly notes: readonly PlanNoteCategory[] | null;
  readonly rehearsal: Rehearsal | null;
  readonly teams: readonly BriefTeam[];
}

export const openLabel = (count: number): string =>
  count === 1 ? "Open" : `${count} open`;

export const notedTeams = (teams: readonly string[]): string =>
  `For ${teams.join(", ")}`;

/** A key or a key change ("Bb to C"), with each key in it written by `write`. */
export const eachKey = (
  label: string,
  write: (key: string) => string
): string =>
  label
    .split(" to ")
    .map((key) => write(key))
    .join(" to ");

/** The times by congregation day; a day's label is null when there is only one. */
export const briefDays = (
  times: readonly BriefTime[],
  timeZone: string
): { label: string | null; times: BriefTime[] }[] => {
  // Hermes has no Map.groupBy.
  const days = new Map<string, BriefTime[]>();
  for (const time of times) {
    const label = formatCalendarDateLabel(
      time.startsAt,
      timeZone,
      "weekdayMonthDay"
    );
    days.set(label, [...(days.get(label) ?? []), time]);
  }
  return Array.from(days, ([label, dayTimes]) => ({
    label: days.size === 1 ? null : label,
    times: dayTimes,
  }));
};

/** Everything on the page comes from Planning Center, so none of it may be read as markup. */
const escapeHtml = (text: string): string =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/** An element around text, or nothing when there is no text. */
const line = (
  tag: "h1" | "h2" | "h3" | "p" | "span" | "b",
  className: string,
  text: string | null
): string =>
  text === null || text === ""
    ? ""
    : `<${tag} class="${className}">${escapeHtml(text)}</${tag}>`;

const timesHtml = (times: readonly BriefTime[], timeZone: string): string =>
  times.length === 0
    ? line("p", "quiet", "No times yet")
    : briefDays(times, timeZone)
        .map(
          (day) =>
            line("p", "day", day.label) +
            day.times
              .map(
                (time) =>
                  `<div class="row"><b class="when">${escapeHtml(formatTimeOfDay(time.startsAt, timeZone))}</b><div class="fill">${escapeHtml(time.name)}${line("p", "small quiet", time.called.join(", "))}</div></div>`
              )
              .join("")
        )
        .join("");

const itemHtml = (item: BriefItem, timeZone: string): string => {
  if (item.kind === "header") {
    return line("h3", "", item.title);
  }
  const starts = briefStartLabel(item, timeZone) ?? "";
  const length = item.length === null ? null : formatDuration(item.length);
  const notes = item.notes
    .map(
      (note) =>
        `<p class="small">${line("b", "", note.category)} <span class="quiet lines">${escapeHtml(note.content)}</span></p>`
    )
    .join("");
  return `<div class="row"><span class="starts quiet">${escapeHtml(starts)}</span><div class="fill">${line("p", "small amber", item.keyChange)}<p>${line("b", "", item.title)} ${line("b", "key", item.key === null ? null : eachKey(item.key, displayKey))} ${line("span", "small quiet", item.arrangement)}</p>${line("p", "small quiet", item.sequence.join(", "))}${line("p", "small lines", item.description)}${notes}</div><span class="quiet">${escapeHtml(length ?? "")}</span></div>`;
};

const positionHtml = (position: BriefPosition): string => {
  const people = position.people
    .map(
      (person) =>
        `<p>${escapeHtml(person.name)} ${line("span", "small amber nowrap", person.confirmed ? null : "not confirmed")}</p>`
    )
    .join("");
  const open =
    position.openCount === 0
      ? ""
      : line("p", "red", openLabel(position.openCount));
  return `<div class="row"><span class="position quiet">${escapeHtml(position.name)}</span><div class="fill">${people}${open}</div></div>`;
};

const teamsHtml = (teams: readonly BriefTeam[]): string =>
  teams.length === 0
    ? line("p", "quiet", "No one is scheduled yet")
    : teams
        .map(
          (team) =>
            `<section class="team">${line("h3", "", team.name)}${team.positions.map((position) => positionHtml(position)).join("")}</section>`
        )
        .join("");

const notesHtml = (notes: Brief["notes"]): string => {
  const written =
    notes === null
      ? line("p", "quiet", "Couldn’t load the notes")
      : notes
          .map(
            ({ name, notes: own }) =>
              `<div class="note">${line("b", "", name)}${own
                .map(
                  ({ content, teams }) =>
                    line("p", "lines", content) +
                    line(
                      "p",
                      "small quiet",
                      teams.length === 0 ? null : notedTeams(teams)
                    )
                )
                .join("")}</div>`
          )
          .join("");
  return written === "" ? "" : `<h2 class="next">Notes</h2>${written}`;
};

/** Why each song needs the time. The page goes to other people, so nothing names who is new. */
const rehearseHtml = (rehearsal: Rehearsal | null): string =>
  rehearsal === null
    ? ""
    : `<div><h2>Rehearse first</h2>${rehearsal.songs
        .map(
          (song) =>
            `<div class="note"><p>${line("b", "", song.title)} ${line("b", "key", song.key === null ? null : eachKey(song.key, displayKey))}</p>${line("p", "small quiet", rehearseReasons(song))}</div>`
        )
        .join("")}${line(
        "p",
        "small quiet",
        rehearsal.newToEverySong.length === 0
          ? null
          : newToEverySongLabel(rehearsal.newToEverySong.length)
      )}</div>`;

/** Sizes are in `em`, so the one size set on the body scales the whole page. */
const styles = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { color: #1c1f1d; font-family: -apple-system, system-ui, sans-serif; line-height: 1.35; }
h1 { font-size: 1.9em; font-weight: 600; line-height: 1.15; }
h2 { font-size: 1.2em; font-weight: 600; margin-bottom: .4em; }
h3 { font-size: .8em; font-weight: 600; letter-spacing: .04em; margin: .9em 0 .25em; text-transform: uppercase; }
h2 + h3, h2 + .team h3 { margin-top: 0; }
b { font-weight: 600; }
.quiet { color: #626a65; }
.amber { color: #8a5a00; }
.red { color: #ac002c; }
.small { font-size: .85em; }
.lines { white-space: pre-line; }
.clock { font-size: .75em; font-weight: 400; margin-left: .5em; }
.columns { margin-top: 1.4em; }
.side { float: right; width: 43%; }
.side > div + div { margin-top: 1.4em; }
.order { margin-right: 47%; }
.row { break-inside: avoid; display: flex; font-variant-numeric: tabular-nums; gap: .9em; padding: .18em 0; }
.fill { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.when, .starts { flex: none; white-space: nowrap; width: 5.2em; }
.position { flex: none; overflow-wrap: anywhere; width: 36%; }
.day { color: #626a65; font-size: .85em; font-weight: 500; margin-top: .4em; }
.key { margin-left: .3em; }
.next { margin-top: 1.4em; }
.note { break-inside: avoid; overflow-wrap: anywhere; padding: .18em 0; }
.nowrap { white-space: nowrap; }
.team { break-inside: avoid; }
`;

/** The brief as a printable page, with body text `fontSize` points tall. */
export const briefPageHtml = (
  brief: Brief,
  timeZone: string,
  fontSize: number
): string => {
  const order =
    brief.order.length === 0
      ? line("p", "quiet", "Nothing in the order yet")
      : brief.order.map((item) => itemHtml(item, timeZone)).join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escapeHtml(brief.title)}</title>
<style>${styles}</style>
</head>
<body style="font-size: ${fontSize}px">
${line("h1", "", brief.title)}
${line("p", "quiet", brief.detail)}
<div class="columns">
<div class="side"><div><h2>Times</h2>${timesHtml(brief.times, timeZone)}</div>${rehearseHtml(brief.rehearsal)}<div><h2>Team</h2>${teamsHtml(brief.teams)}</div></div>
<div class="order"><h2>Order${line("span", "clock quiet", brief.clock)}</h2>${order}${notesHtml(brief.notes)}</div>
</div>
</body>
</html>`;
};
