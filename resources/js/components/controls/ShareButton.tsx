import { router } from '@inertiajs/react';
import { useState } from 'react';

interface Props {
    conceptSlug: string;
    state: Record<string, string | number>;
    seed: number;
}

type Status = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; copied: boolean } | { kind: 'failed' };

// Saves the current controls and seed, then the server redirects to the
// exploration's short URL. preserveState keeps the page (and its simulation)
// as it is; only the address bar changes, and that address is the link.
export function ShareButton({ conceptSlug, state, seed }: Props) {
    const [status, setStatus] = useState<Status>({ kind: 'idle' });

    const share = () => {
        setStatus({ kind: 'saving' });
        router.post(
            '/explorations',
            { concept_slug: conceptSlug, state, seed },
            {
                preserveState: true,
                preserveScroll: true,
                onSuccess: () => {
                    void copy(window.location.href).then((copied) => setStatus({ kind: 'saved', copied }));
                },
                onError: () => setStatus({ kind: 'failed' }),
            },
        );
    };

    return (
        <div className="flex flex-col gap-1">
            <button
                type="button"
                onClick={share}
                disabled={status.kind === 'saving'}
                className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-surface hover:opacity-90 disabled:opacity-60"
            >
                {status.kind === 'saving' ? 'Saving…' : 'Share'}
            </button>
            <p className="min-h-4 text-xs text-ink-3" role="status">
                {status.kind === 'saved' &&
                    (status.copied ? 'Link copied.' : 'Link saved. Copy it from the address bar.')}
                {status.kind === 'failed' && 'The link could not be saved. Try again.'}
            </p>
        </div>
    );
}

async function copy(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}
