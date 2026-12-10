import { useEffect, useRef, useState } from 'react';

import { createModuleWorker } from '@/lib/worker';
import additiveWorkerUrl from '@/workers/additive.worker?worker&url';
import type { FromWorker, ProcessParams, ToWorker } from '@/workers/protocol';

export interface SimulationConfig extends ProcessParams {
    n: number;
    seed: number;
}

export interface Simulation {
    // Draws 0 .. received - 1, without the page's center. The array may be longer than `received`.
    values: Float64Array;
    received: number;
    done: boolean;
    error?: string;
}

// Streams draws from the worker. Raising `n` with the same process and seed
// extends the existing draws instead of starting over: draw i depends only on
// its index, so the new draws line up exactly. Any other change starts fresh.
export function useSimulation({ shock, k, scale, noiseSd, n, seed }: SimulationConfig): Simulation {
    const worker = useRef<Worker>(undefined);
    const runId = useRef(0);
    const store = useRef({ key: '', values: new Float64Array(0), received: 0 });
    const [simulation, setSimulation] = useState<Simulation>(() => ({
        values: new Float64Array(0),
        received: 0,
        done: false,
    }));

    useEffect(() => {
        const instance = createModuleWorker(additiveWorkerUrl, 'additive');
        worker.current = instance;

        return () => {
            instance.terminate();
            worker.current = undefined;
        };
    }, []);

    useEffect(() => {
        const instance = worker.current;
        if (!instance) return;

        const key = JSON.stringify([shock, k, scale, noiseSd, seed]);
        const current = store.current;
        const fresh = current.key !== key;
        if (fresh) {
            store.current = { key, values: new Float64Array(n), received: 0 };
        } else if (current.values.length < n) {
            // Grow by at least doubling, so adding a few draws at a time stays cheap.
            const grown = new Float64Array(Math.max(n, current.values.length * 2));
            grown.set(current.values.subarray(0, current.received));
            current.values = grown;
        }

        const state = store.current;
        const publish = (extra: Partial<Simulation> = {}) =>
            setSimulation({ values: state.values, received: state.received, done: state.received >= n, ...extra });

        if (state.received >= n) {
            publish();
            return;
        }

        const id = ++runId.current;
        const start = state.received;
        // A fresh run keeps the previous draws on screen until its first chunk
        // arrives, so stepping a parameter (time in the diffusion example) does not flicker.
        if (!fresh) publish();

        instance.onmessage = (event: MessageEvent<FromWorker>) => {
            const message = event.data;
            if (message.runId !== id) return;

            if (message.type === 'chunk') {
                state.values.set(message.values, message.start);
                state.received = message.start + message.values.length;
                publish();
            } else if (message.type === 'error') {
                publish({ done: true, error: message.message });
            }
        };
        instance.onerror = (event) =>
            publish({ done: true, error: event.message || 'The simulation worker failed to load.' });

        // About two million shocks' worth of work per chunk: small runs arrive in one
        // message, and a million draws do not mean thousands of re-renders. Coin
        // shocks are read 64 at a time, so each costs about 1/64 as much.
        const cost = shock === 'coin' ? Math.max(1, k / 64) : Math.max(1, k);
        const chunkSize = Math.min(200_000, Math.max(500, Math.round(2_000_000 / cost)));
        send(instance, { type: 'run', runId: id, shock, k, scale, noiseSd, start, n, seed, chunkSize });

        return () => send(instance, { type: 'cancel', runId: id });
    }, [shock, k, scale, noiseSd, n, seed]);

    return simulation;
}

function send(worker: Worker, message: ToWorker): void {
    worker.postMessage(message);
}
