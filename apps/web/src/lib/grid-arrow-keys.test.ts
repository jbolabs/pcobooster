// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { controlTowards } from "@/lib/grid-arrow-keys";

const reach = (from: string, key: string): string | undefined => {
  document.body.innerHTML = `
    <table>
      <thead><tr><th></th><th><a href="/jan3" id="jan3"></a></th><th><a href="/jan10" id="jan10"></a></th></tr></thead>
      <tbody>
        <tr><th>Drums</th><td><button id="drums3"></button></td><td></td></tr>
        <tr><th colspan="3"><button id="more"></button></th></tr>
        <tr><th>Keys</th><td><button id="keys3a"></button><button id="keys3b"></button></td><td><button id="keys10"></button></td></tr>
      </tbody>
    </table>`;
  const control = document.querySelector(`#${from}`);
  return control === null ? undefined : controlTowards(control, key)?.id;
};

describe("arrow keys in a grid", () => {
  it.each([
    ["the next week", "keys3a", "ArrowRight", "keys10"],
    ["the last one a shorter cell has", "keys3b", "ArrowRight", "keys10"],
    ["back a week", "keys10", "ArrowLeft", "keys3a"],
    ["the next person in the same cell", "keys3a", "ArrowDown", "keys3b"],
    ["past a row that isn’t split by week", "drums3", "ArrowDown", "keys3a"],
    ["the last person of the cell above", "keys10", "ArrowUp", "jan10"],
    ["up to the date", "drums3", "ArrowUp", "jan3"],
  ])("reaches %s", (_, from, key, expected) => {
    expect(reach(from, key)).toBe(expected);
  });

  it("stays put at the edge and for other keys", () => {
    expect([
      reach("keys10", "ArrowRight"),
      reach("keys10", "ArrowDown"),
      reach("keys10", "Enter"),
      reach("keys3b", "ArrowUp"),
    ]).toStrictEqual([undefined, undefined, undefined, "keys3a"]);
  });
});
