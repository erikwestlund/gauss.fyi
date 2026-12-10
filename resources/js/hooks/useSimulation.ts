import { useEffect, useRef, useState } from 'react';

import type { Shock } from '@/lib/additive';
import { createModuleWorker } from '@/lib/worker';
import additiveWorkerUrl from '@/workers/additive.worker?worker&url';
import type { FromWorker, ToWorker } from '@/workers/protocol';

const CHUNK_SIZE = 2_000;

export interface SimulationConfig {
    shock: Shock;
    k: number;
    reps: number;
    seed: number;
}

export interface Simulation {
    // Sums for draws 0 .. received - 1. The array is replaced when the config changes.
    sums: Float64Array;
    received: number;
    done: boolean;
    error?: string;
}

// Streams sums from the worker. Every config change starts a new run and
// drops chunks that still arrive from the previous one.
export function useSimulation({ shock, k, reps, seed }: SimulationConfig): Simulation {
    const worker = useRef<Worker>(undefined);
    const runId = useRef(0);
    const [simulation, setSimulation] = useState<Simulation>(() => empty(reps));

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
        const sums = new Float64Array(reps);
        setSimulation({ sums, received: 0, done: false });

        instance.onmessage = (event: MessageEvent<FromWorker>) => {
            const message = event.data;
            if (message.runId !== id) return;

            if (message.type === 'chunk') {
                sums.set(message.sums, message.start);
                setSimulation({ sums, received: message.start + message.sums.length, done: false });
            } else if (message.type === 'done') {
                setSimulation({ sums, received: reps, done: true });
            } else {
                setSimulation({ sums, received: 0, done: true, error: message.message });
            }
        };
        instance.onerror = (event) => {
            setSimulation({
                sums,
                received: 0,
                done: true,
                error: event.message || 'The simulation worker failed to load.',
            });
        };

        send(instance, { type: 'run', runId: id, shock, k, reps, seed, chunkSize: CHUNK_SIZE });

        return () => send(instance, { type: 'cancel', runId: id });
    }, [shock, k, reps, seed]);

    return simulation;
}

function send(worker: Worker, message: ToWorker): void {
    worker.postMessage(message);
}

function empty(reps: number): Simulation {
    return { sums: new Float64Array(reps), received: 0, done: false };
}
