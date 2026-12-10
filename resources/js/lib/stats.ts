// The one place that loads the stats WebAssembly module.
//
// `wasm-pack build --target web` writes two files to resources/js/wasm/:
//   stats_wasm.js        JS glue: an `init` function plus one wrapper per Rust export
//   stats_wasm_bg.wasm   the compiled Rust
//
// The glue cannot find the .wasm file on its own once Vite has bundled and
// hashed it, so we ask Vite for the file's URL with `?url` and hand it to
// `init`. Vite serves the file as-is in dev and emits it with a content hash
// in production. No Vite WASM plugin is involved.
//
// This module works on the main thread and inside Web Workers.
import init, * as wasm from '@/wasm/stats_wasm.js';
import wasmUrl from '@/wasm/stats_wasm_bg.wasm?url';

export type Stats = typeof wasm;

export { DistKind } from '@/wasm/stats_wasm.js';

let loading: Promise<Stats> | undefined;

// Fetches and instantiates the module once per thread. Later calls reuse it.
export function loadStats(): Promise<Stats> {
    loading ??= init({ module_or_path: wasmUrl }).then(() => wasm);

    return loading;
}
