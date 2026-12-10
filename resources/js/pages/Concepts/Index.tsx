import { Link } from '@inertiajs/react';

import { SiteLayout } from '@/layouts/SiteLayout';
import type { Concept } from '@/types/concept';

interface Props {
    concepts: Concept[];
}

export default function Index({ concepts }: Props) {
    return (
        <SiteLayout title="Statistics simulations">
            <div className="flex max-w-2xl flex-col gap-3">
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">Topics</h1>
                <p className="text-lg text-ink-2">
                    Each topic sets up a process that generates data. Change the process to see how the distribution
                    changes.
                </p>
            </div>
            <ol className="grid gap-3 sm:grid-cols-2">
                {concepts.map((concept) => (
                    <li key={concept.slug}>
                        <Link
                            href={`/concepts/${concept.slug}`}
                            className="flex h-full flex-col gap-1 rounded-2xl bg-card p-4 shadow-[0_6px_18px_-10px_rgba(43,33,24,0.35)] transition-transform hover:-translate-y-0.5 motion-reduce:transition-none"
                        >
                            <span className="text-lg font-bold tracking-tight text-ink">{concept.title}</span>
                            <span className="text-[15px] text-ink-2">{concept.summary}</span>
                        </Link>
                    </li>
                ))}
            </ol>
        </SiteLayout>
    );
}
