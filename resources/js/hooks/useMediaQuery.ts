import { useSyncExternalStore } from 'react';

import { isDark, subscribeToTheme } from '@/lib/theme';

export function useMediaQuery(query: string): boolean {
    return useSyncExternalStore(
        (onChange) => {
            const list = window.matchMedia(query);
            list.addEventListener('change', onChange);

            return () => list.removeEventListener('change', onChange);
        },
        () => window.matchMedia(query).matches,
        () => false,
    );
}

export function usePrefersReducedMotion(): boolean {
    return useMediaQuery('(prefers-reduced-motion: reduce)');
}

// Whether the page shows dark colors: the reader's choice, or else the system's.
export function usePrefersDark(): boolean {
    return useSyncExternalStore(subscribeToTheme, isDark, () => false);
}
