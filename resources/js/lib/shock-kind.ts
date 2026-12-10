import type { Shock } from '@/lib/examples';
import { ShockKind } from '@/wasm/stats_wasm.js';

// The page names shocks with strings; WASM takes its own enum.
export function toShockKind(shock: Shock): ShockKind {
    switch (shock) {
        case 'coin':
            return ShockKind.Coin;
        case 'uniform':
            return ShockKind.Uniform;
    }
}
