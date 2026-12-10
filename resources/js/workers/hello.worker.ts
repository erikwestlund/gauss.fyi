// Scaffold check: proves the WASM module loads inside a Web Worker and that a
// Float64Array result can be transferred back without copying.
import { DistKind, loadStats } from '@/lib/stats';

export interface HelloRequest {
    xs: number[];
}

export interface HelloResponse {
    version: string;
    densities: Float64Array;
}

self.onmessage = async (event: MessageEvent<HelloRequest>) => {
    const stats = await loadStats();
    const densities = stats.pdf_grid(DistKind.Normal, [0, 1], event.data.xs);
    const response: HelloResponse = { version: stats.version(), densities };

    self.postMessage(response, { transfer: [densities.buffer] });
};
