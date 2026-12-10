import { Head, Link } from '@inertiajs/react';

import type { Concept } from '@/types/concept';

interface Props {
    concepts: Concept[];
}

export default function Index({ concepts }: Props) {
    return (
        <>
            <Head title="Statistics you can change" />
            <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-10 px-4 py-10 sm:px-6 lg:py-16">
                <header className="flex flex-col gap-3">
                    <p className="font-serif text-xl text-ink">gauss.fyi</p>
                    <h1 className="font-serif text-4xl leading-tight text-ink sm:text-5xl">
                        Statistics you can change
                    </h1>
                    <p className="text-lg text-ink-2">
                        Each page sets up a process that generates data. Change the process and watch what the data
                        does, then read why.
                    </p>
                </header>
                <ol className="flex flex-col divide-y divide-rule border-y border-rule">
                    {concepts.map((concept) => (
                        <li key={concept.slug}>
                            <Link href={`/concepts/${concept.slug}`} className="group flex flex-col gap-1 py-5">
                                <span className="text-xl font-medium text-ink group-hover:underline">
                                    {concept.title}
                                </span>
                                <span className="text-ink-2">{concept.summary}</span>
                            </Link>
                        </li>
                    ))}
                </ol>
            </main>
        </>
    );
}
