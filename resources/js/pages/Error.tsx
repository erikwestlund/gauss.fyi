import { Link } from '@inertiajs/react';

import { SiteLayout } from '@/layouts/SiteLayout';

interface Props {
    error: {
        status: number;
        message: string;
    };
}

const HEADINGS: Record<number, string> = {
    403: 'You can’t open this page',
    404: 'Page not found',
    419: 'This page expired',
    429: 'Too many requests',
    500: 'Something went wrong',
    503: 'Back soon',
};

export default function Error({ error }: Props) {
    const heading = HEADINGS[error.status] ?? 'Something went wrong';

    return (
        <SiteLayout>
            <div className="flex max-w-2xl flex-col gap-4 py-12">
                <p className="font-mono text-sm text-ink-3">Error {error.status}</p>
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">{heading}</h1>
                <p className="text-lg text-ink-2">{error.message}</p>
                <p>
                    <Link href="/" className="btn btn-primary">
                        Browse questions
                    </Link>
                </p>
            </div>
        </SiteLayout>
    );
}
