import { Head, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

interface Props {
    title: string;
    summary: string;
    children: ReactNode;
}

export function ConceptLayout({ title, summary, children }: Props) {
    return (
        <>
            <Head title={title} />
            <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-8 px-4 py-6 sm:px-6 lg:py-10">
                <header className="flex items-center justify-between">
                    <Link href="/" className="font-serif text-xl text-ink">
                        gauss.fyi
                    </Link>
                    <nav>
                        <Link href="/" className="text-sm text-ink-2 hover:text-ink">
                            All concepts
                        </Link>
                    </nav>
                </header>
                <div className="flex max-w-3xl flex-col gap-3">
                    <h1 className="font-serif text-4xl leading-tight text-ink sm:text-5xl">{title}</h1>
                    <p className="text-lg text-ink-2">{summary}</p>
                </div>
                {children}
            </div>
        </>
    );
}
