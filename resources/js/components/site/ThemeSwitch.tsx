import { useSyncExternalStore } from 'react';

import { type ThemeChoice, setTheme, storedTheme, subscribeToTheme } from '@/lib/theme';

const OPTIONS: { value: ThemeChoice; label: string; icon: string }[] = [
    {
        value: 'light',
        label: 'Light',
        icon: 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.66-5.66 1.41-1.41M4.93 19.07l1.41-1.41m0-11.32L4.93 4.93m14.14 14.14-1.41-1.41M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    },
    { value: 'system', label: 'System', icon: 'M4 5h16v11H4zM9 20h6M12 16v4' },
    { value: 'dark', label: 'Dark', icon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z' },
];

// Light, system, or dark. Defaults to the system's scheme.
export function ThemeSwitch() {
    // The server renders "system"; the stored choice shows after hydration.
    const choice = useSyncExternalStore(subscribeToTheme, storedTheme, () => 'system' as ThemeChoice);

    return (
        <div
            role="radiogroup"
            aria-label="Color theme"
            className="flex items-center gap-0.5 rounded-full border border-rule p-0.5"
        >
            {OPTIONS.map((option) => {
                const active = option.value === choice;
                return (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={option.label}
                        title={option.label}
                        onClick={() => setTheme(option.value)}
                        className={`grid size-7 place-items-center rounded-full ${active ? 'bg-paper-2 text-ink' : 'text-ink-3 hover:text-ink'}`}
                    >
                        <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                            className="fill-none stroke-current"
                        >
                            <path d={option.icon} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </button>
                );
            })}
        </div>
    );
}
