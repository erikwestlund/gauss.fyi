import { useEffect, useState } from 'react';

import { loadStats, type Stats } from '@/lib/stats';

// The WASM module on the main thread, or undefined while it loads.
export function useStats(): Stats | undefined {
    const [stats, setStats] = useState<Stats>();

    useEffect(() => {
        let active = true;
        void loadStats().then((loaded) => active && setStats(loaded));

        return () => {
            active = false;
        };
    }, []);

    return stats;
}
