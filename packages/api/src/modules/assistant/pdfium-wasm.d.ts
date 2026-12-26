/** Bundlers hand a Worker a `.wasm` import as a compiled module. */
declare module "@hyzyla/pdfium/pdfium.wasm" {
  const wasm: WebAssembly.Module;
  export default wasm;
}
