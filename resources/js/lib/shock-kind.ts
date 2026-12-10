import type { Shock } from '@/lib/additive';
import { ShockKind } from '@/wasm/stats_wasm.js';

// The page names shocks with strings (they appear in saved state); WASM takes its own enum.
export function toShockKind(shock: Shock): ShockKind {
    switch (shock) {
        case 'uniform':
            return ShockKind.Uniform;
        case 'exponential':
            return ShockKind.Exponential;
        case 'bimodal':
            return ShockKind.Bimodal;
    }
}
