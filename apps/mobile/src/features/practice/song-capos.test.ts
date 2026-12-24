import { describe, expect, it } from "vitest";

import { decodeSongCapos, songCapo, withSongCapo } from "./song-capos";

describe("capos kept on the device", () => {
  it("keeps each arrangement's capo through storage and forgets one taken off", () => {
    const saved = withSongCapo(withSongCapo({}, "a1", 2), "a2", 4);
    const restored = decodeSongCapos(structuredClone(saved));
    expect(songCapo(restored, "a1")).toBe(2);
    expect(songCapo(restored, "a2")).toBe(4);
    expect(songCapo(withSongCapo(restored, "a1", 0), "a1")).toBe(0);
    expect(songCapo(restored, "a3")).toBe(0);
  });

  it("starts without a capo when the saved value is malformed", () => {
    expect(songCapo(decodeSongCapos({ a1: { capo: "two" } }), "a1")).toBe(0);
  });
});
