import { createMemoryHistory } from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { visitTrailOf } from "@/lib/visit-trail";

const visit = (history: RouterHistory, ...paths: string[]) => {
  for (const path of paths) {
    history.push(path);
  }
};

const openAt = (path: string) => {
  const history = createMemoryHistory({ initialEntries: [path] });
  return { history, trail: visitTrailOf(history) };
};

describe(visitTrailOf, () => {
  it("gives a list its search back when it is returned to", () => {
    const { history, trail } = openAt("/songs");
    trail.keep("songs.search", "grace");
    visit(history, "/songs/7");
    expect(trail.read("songs.search") ?? "fresh").toBe("fresh");
    history.back();
    expect(trail.read("songs.search")).toBe("grace");
  });

  it("starts fresh when the list is opened again", () => {
    const { history, trail } = openAt("/songs");
    trail.keep("songs.search", "grace");
    visit(history, "/people", "/songs");
    expect(trail.read("songs.search") ?? "fresh").toBe("fresh");
    history.go(-2);
    expect(trail.read("songs.search")).toBe("grace");
  });

  it("tells a return with Back from opening a page", () => {
    const { history, trail } = openAt("/songs");
    visit(history, "/songs/7");
    expect(trail.isReturn()).toBeFalsy();
    history.back();
    expect(trail.isReturn()).toBeTruthy();
    visit(history, "/people");
    expect(trail.isReturn()).toBeFalsy();
  });

  it("forgets pages a new one replaced in the browser's history", () => {
    const { history, trail } = openAt("/people");
    visit(history, "/songs");
    trail.keep("songs.search", "grace");
    history.back();
    visit(history, "/songs");
    expect(trail.read("songs.search") ?? "fresh").toBe("fresh");
  });

  it("keeps the search when the list's filter changes the URL", () => {
    const { history, trail } = openAt("/songs");
    trail.keep("songs.search", "grace");
    history.replace("/songs?show=never");
    expect(trail.read("songs.search")).toBe("grace");
  });

  it("counts the steps up to the list a page was opened from", () => {
    const { history, trail } = openAt("/services");
    visit(
      history,
      "/services/501/plans/9/plan",
      "/services/501/plans/9/assign",
      "/services/501/plans/10/assign"
    );
    expect(trail.stepsUpTo("/services")).toBe(-3);
  });

  it("has no way back up when another section came between", () => {
    const { history, trail } = openAt("/songs");
    visit(history, "/songs/7", "/services/501/plans/9/plan", "/songs/8");
    expect(trail.stepsUpTo("/songs")).toBeNull();
  });

  it("has no way back up from a page opened directly", () => {
    const { trail } = openAt("/people/12");
    expect(trail.stepsUpTo("/people")).toBeNull();
  });
});
