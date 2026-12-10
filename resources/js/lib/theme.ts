// The reader's color theme: light, dark, or the system's. The choice is kept
// in localStorage and applied as data-theme on <html>; "system" removes the
// attribute so the prefers-color-scheme media query decides. An inline script
// in app.html applies the stored choice before the first paint.
export type ThemeChoice = 'light' | 'system' | 'dark';

const KEY = 'gauss-theme';
const EVENT = 'gauss-theme-change';

export function storedTheme(): ThemeChoice {
    try {
        const value = window.localStorage.getItem(KEY);
        return value === 'light' || value === 'dark' ? value : 'system';
    } catch {
        return 'system';
    }
}

export function setTheme(choice: ThemeChoice): void {
    try {
        if (choice === 'system') window.localStorage.removeItem(KEY);
        else window.localStorage.setItem(KEY, choice);
    } catch {
        // Storage can be unavailable (private windows); the choice still applies to this page.
    }
    if (choice === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', choice);
    window.dispatchEvent(new Event(EVENT));
}

// Calls `onChange` when the reader's choice or the system's scheme changes.
export function subscribeToTheme(onChange: () => void): () => void {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    system.addEventListener('change', onChange);
    window.addEventListener(EVENT, onChange);
    window.addEventListener('storage', onChange);

    return () => {
        system.removeEventListener('change', onChange);
        window.removeEventListener(EVENT, onChange);
        window.removeEventListener('storage', onChange);
    };
}

// Whether the page is showing dark colors right now.
export function isDark(): boolean {
    const forced = document.documentElement.getAttribute('data-theme');
    if (forced === 'dark') return true;
    if (forced === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
}
