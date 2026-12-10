import type { ReactNode } from 'react';

// The raised card that holds one example's figure and controls.
export function Stage({ label, children }: { label: string; children: ReactNode }) {
    return (
        <section
            className="flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-[0_10px_30px_-18px_rgba(43,33,24,0.5)] sm:p-5"
            aria-label={label}
        >
            {children}
        </section>
    );
}
