import { Head } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import { DistKind, loadStats } from '@/lib/stats';
import { createModuleWorker } from '@/lib/worker';
import helloWorkerUrl from '@/workers/hello.worker?worker&url';
import type { HelloRequest, HelloResponse } from '@/workers/hello.worker';

const xs = [-2, -1, 0, 1, 2];

interface Result {
    version: string;
    densities: Float64Array;
}

// Scaffold check page: one WASM call on the main thread, one inside a worker.
export default function Hello() {
    const [main, setMain] = useState<Result>();
    const [worker, setWorker] = useState<Result>();
    const [error, setError] = useState<string>();

    useEffect(() => {
        loadStats()
            .then((stats) =>
                setMain({ version: stats.version(), densities: stats.pdf_grid(DistKind.Normal, [0, 1], xs) }),
            )
            .catch((e: unknown) => setError(String(e)));

        const hello = createModuleWorker(helloWorkerUrl, 'hello');
        hello.onmessage = (event: MessageEvent<HelloResponse>) => setWorker(event.data);
        hello.onerror = (event) => setError(`Worker failed: ${event.message || 'could not load the worker script'}`);
        hello.postMessage({ xs } satisfies HelloRequest);

        return () => hello.terminate();
    }, []);

    return (
        <>
            <Head title="WASM check" />

            <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 bg-white p-8 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
                <h1 className="text-2xl font-semibold">WASM check</h1>
                <p className="text-zinc-600 dark:text-zinc-400">
                    Standard normal density from the stats-wasm module, computed on the main thread and in a Web Worker.
                </p>

                {error && (
                    <p role="alert" className="text-red-700 dark:text-red-400">
                        {error}
                    </p>
                )}

                <table className="w-full text-left tabular-nums">
                    <thead>
                        <tr className="border-b border-zinc-200 dark:border-zinc-800">
                            <th className="py-2 font-medium">x</th>
                            <th className="py-2 font-medium">Main thread</th>
                            <th className="py-2 font-medium">Worker</th>
                        </tr>
                    </thead>
                    <tbody>
                        {xs.map((x, i) => (
                            <tr key={x} className="border-b border-zinc-100 dark:border-zinc-900">
                                <td className="py-1">{x}</td>
                                <td className="py-1" data-testid="main-density">
                                    {main?.densities[i].toFixed(6) ?? '…'}
                                </td>
                                <td className="py-1" data-testid="worker-density">
                                    {worker?.densities[i].toFixed(6) ?? '…'}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                <p className="text-sm text-zinc-500">
                    stats-wasm <span data-testid="main-version">{main?.version ?? '…'}</span> (main),{' '}
                    <span data-testid="worker-version">{worker?.version ?? '…'}</span> (worker)
                </p>
            </main>
        </>
    );
}
