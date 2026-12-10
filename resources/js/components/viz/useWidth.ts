import { useLayoutEffect, useRef, useState } from 'react';

// Tracks an element's width, so charts redraw at their real size.
export function useWidth<T extends HTMLElement>(fallback = 640) {
    const ref = useRef<T>(null);
    const [width, setWidth] = useState(fallback);

    useLayoutEffect(() => {
        const element = ref.current;
        if (!element) return;

        const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.floor(entry.contentRect.width))));
        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    return [ref, width] as const;
}
