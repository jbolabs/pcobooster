// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { keepFocusNearby } from "@/lib/keep-focus-nearby";

const byId = (id: string): HTMLElement => {
  const element = document.querySelector<HTMLElement>(`#${id}`);
  if (element === null) {
    throw new Error(`No #${id}`);
  }
  return element;
};

const press = (type: "keydown" | "keyup") => {
  document.dispatchEvent(new KeyboardEvent(type, { key: "Enter" }));
};

const settle = async () => {
  await vi.advanceTimersByTimeAsync(500);
};

const focused = () => document.activeElement?.id;

const removeWithKeyboard = async (focusId: string, removeId: string) => {
  byId(focusId).focus();
  press("keydown");
  byId(removeId).remove();
  press("keyup");
  await settle();
};

describe(keepFocusNearby, () => {
  let stop: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = `
    <main id="page" tabindex="-1">
      <button id="toolbar">Add</button>
      <ul>
        <li id="row-1"><input id="name-1" /><button id="delete-1">x</button></li>
        <li id="row-2"><input id="name-2" /><button id="delete-2">x</button></li>
        <li id="row-3"><input id="name-3" /><button id="delete-3">x</button></li>
      </ul>
    </main>
    <div id="popup"><button id="unschedule">Unschedule</button></div>`;
    stop = keepFocusNearby(document, "page");
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it("moves to the row that took a deleted row's place", async () => {
    await removeWithKeyboard("delete-2", "row-2");
    expect(focused()).toBe("delete-3");
  });

  it("moves back a row after the last one is deleted", async () => {
    await removeWithKeyboard("delete-3", "row-3");
    expect(focused()).toBe("delete-2");
  });

  it("returns to the page control that opened a closed popup", async () => {
    byId("toolbar").focus();
    await removeWithKeyboard("unschedule", "popup");
    expect(focused()).toBe("toolbar");
  });

  it("moves to the page when everything around the control is gone", async () => {
    byId("delete-1").focus();
    press("keydown");
    byId("page").innerHTML = "<p>Another page</p>";
    press("keyup");
    await settle();
    expect(focused()).toBe("page");
  });

  it("starts at the page itself after opening another one", async () => {
    byId("delete-1").focus();
    press("keydown");
    window.history.pushState(null, "", "/songs/7000");
    byId("row-1").remove();
    press("keyup");
    await settle();
    expect(focused()).toBe("page");
  });

  it("waits for a held key, so it cannot press the next control", async () => {
    byId("delete-1").focus();
    press("keydown");
    byId("row-1").remove();
    await settle();
    expect(document.activeElement).toBe(document.body);
    press("keyup");
    await settle();
    expect(focused()).toBe("delete-2");
  });

  it("leaves focus alone for someone using a pointer", async () => {
    byId("delete-1").focus();
    document.dispatchEvent(new Event("pointerdown"));
    byId("row-1").remove();
    await settle();
    expect(document.activeElement).toBe(document.body);
  });
});
