/** Bundlers hand a Worker its WebAssembly compiled; Node compiles the same file for unit tests. */
import { readFile } from "node:fs/promises";
import path from "node:path";

export default await WebAssembly.compile(
  await readFile(
    path.resolve(
      import.meta.dirname,
      "../../packages/api/node_modules/@hyzyla/pdfium/dist/pdfium.wasm"
    )
  )
);
