import { Link } from '@inertiajs/react';

import { SiteLayout } from '@/layouts/SiteLayout';
import type { TagSummary } from '@/types/concept';

interface Props {
    tags: TagSummary[];
}

export default function Index({ tags }: Props) {
    return (
        <SiteLayout>
            <div className="flex max-w-4xl flex-col gap-3">
                <p className="text-sm text-ink-2">
                    <Link href="/" className="hover:text-ink hover:underline">
                        Questions
                    </Link>
                </p>
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">Tags</h1>
                <p className="text-lg text-ink-2">Browse interactive walkthroughs by statistical area.</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {tags.map((tag) => (
                    <li key={tag.slug}>
                        <Link
                            href={`/tags/${tag.slug}`}
                            className="flex items-baseline justify-between gap-4 rounded-2xl bg-card px-5 py-4 shadow-[0_10px_30px_-18px_rgba(43,33,24,0.4)] transition-transform hover:-translate-y-0.5 motion-reduce:transition-none"
                        >
                            <span className="text-lg font-bold tracking-tight text-ink">{tag.label}</span>
                            <span className="font-mono text-xs text-ink-3">
                                {tag.count} {tag.count === 1 ? 'question' : 'questions'}
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </SiteLayout>
    );
}
