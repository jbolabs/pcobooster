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

  it("counts the steps from a plan up to My schedule", () => {
    const { history, trail } = openAt("/my-schedule");
    visit(
      history,
      "/services/501/plans/9/brief",
      "/services/501/plans/10/brief"
    );
    expect(trail.stepsUpTo("/my-schedule")).toBe(-2);
    expect(trail.stepsUpTo("/services")).toBeNull();
  });

  it("leaves My schedule behind once a plan is opened from Services", () => {
    const { history, trail } = openAt("/my-schedule");
    visit(history, "/services", "/services/501/plans/9/overview");
    expect(trail.stepsUpTo("/my-schedule")).toBeNull();
    expect(trail.stepsUpTo("/services")).toBe(-1);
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

  it("gives a plan's tab its row and scroll back when switching to it again", () => {
    const { history, trail } = openAt("/services/5/plans/9/plan");
    trail.keep("plan.row", "42");
    const left = trail.scrollKeyOf(history.location);
    history.replace("/services/5/plans/9/times");
    expect(trail.scrollKeyOf(history.location) === left).toBeFalsy();
    history.replace("/services/5/plans/9/plan");
    expect(trail.isReturn()).toBeTruthy();
    expect(trail.read("plan.row")).toBe("42");
    expect(trail.scrollKeyOf(history.location) === left).toBeTruthy();
  });

  it("opens a plan's other tab afresh", () => {
    const { history, trail } = openAt("/services/5/plans/9/plan");
    trail.keep("plan.row", "42");
    history.replace("/services/5/plans/9/times");
    expect(trail.isReturn()).toBeFalsy();
    expect(trail.read("plan.row") ?? "fresh").toBe("fresh");
  });

  it("opens a plan's tab at its top after another page or for another position", () => {
    const { history, trail } = openAt("/services/5/plans/9/plan");
    trail.keep("plan.row", "42");
    visit(history, "/services", "/services/5/plans/9/plan");
    expect(trail.read("plan.row") ?? "fresh").toBe("fresh");
    visit(
      history,
      "/services/5/plans/9/assign?positionId=1",
      "/services/5/plans/9/assign?positionId=2"
    );
    expect(trail.isReturn()).toBeFalsy();
    visit(history, "/services/5/plans/9/assign?positionId=1");
    expect(trail.isReturn()).toBeTruthy();
  });
});
