import { useEffect, useRef, useState } from 'react';

import { createModuleWorker } from '@/lib/worker';
import additiveWorkerUrl from '@/workers/additive.worker?worker&url';
import type { FromWorker, ProcessParams, ToWorker } from '@/workers/protocol';

const CHUNK_SIZE = 500;

export interface SimulationConfig extends ProcessParams {
    n: number;
    seed: number;
}

export interface Simulation {
    // Draws 0 .. received - 1, without the page's center. Replaced when the config changes.
    values: Float64Array;
    received: number;
    done: boolean;
    error?: string;
}

// Streams draws from the worker. Every config change starts a new run and
// drops chunks that still arrive from the previous one.
export function useSimulation({ shock, k, scale, noiseSd, n, seed }: SimulationConfig): Simulation {
    const worker = useRef<Worker>(undefined);
    const runId = useRef(0);
    const [simulation, setSimulation] = useState<Simulation>(() => ({
        values: new Float64Array(n),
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

        const id = ++runId.current;
        const values = new Float64Array(n);
        setSimulation({ values, received: 0, done: false });

        instance.onmessage = (event: MessageEvent<FromWorker>) => {
            const message = event.data;
            if (message.runId !== id) return;

            if (message.type === 'chunk') {
                values.set(message.values, message.start);
                setSimulation({ values, received: message.start + message.values.length, done: false });
            } else if (message.type === 'done') {
                setSimulation({ values, received: n, done: true });
            } else {
                setSimulation({ values, received: 0, done: true, error: message.message });
            }
        };
        instance.onerror = (event) => {
            setSimulation({
                values,
                received: 0,
                done: true,
                error: event.message || 'The simulation worker failed to load.',
            });
        };

        send(instance, { type: 'run', runId: id, shock, k, scale, noiseSd, n, seed, chunkSize: CHUNK_SIZE });

        return () => send(instance, { type: 'cancel', runId: id });
    }, [shock, k, scale, noiseSd, n, seed]);

    return simulation;
}

function send(worker: Worker, message: ToWorker): void {
    worker.postMessage(message);
}
