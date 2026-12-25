import { playsMusic } from "@pcobooster/planning-center-models/musicians";
import { describe, expect, it } from "vitest";

describe(playsMusic, () => {
  it.each([
    ["Drums", "Band"],
    ["Lead Guitar", "Worship"],
    ["Violin", "Worship Team"],
    ["Lead", "Vocals"],
    ["Worship Leader", "Sunday Team"],
    ["Position 1", "Band"],
    ["Music Director", "Production"],
    ["Worship Pastor", "Staff"],
    ["Worship Team", "Sunday Team"],
    ["Co-Leader", "Band"],
    ["Drums PM", "Band"],
    ["Alto - AM", "Vocals"],
  ])("counts %s on %s", (position, team) => {
    expect(playsMusic(position, team)).toBeTruthy();
  });

  it.each([
    ["Lead Usher", "Welcome"],
    ["Team Lead", "Hosts"],
    ["Sound", "Band"],
    ["Stage Setup", "Band"],
    ["Pastor", "Band"],
    ["Parents of the Choir", "Volunteers"],
    ["Lyrics-AM", "Audio/Visual"],
    ["Pastors / Camera", "Audio/Visual"],
    ["ProPresenter", "Production"],
    ["Mics", "Audio"],
    ["Scripture Reader", "Worship"],
  ])("leaves out %s on %s", (position, team) => {
    expect(playsMusic(position, team)).toBeFalsy();
  });
});
