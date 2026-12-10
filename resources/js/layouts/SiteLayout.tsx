import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { SiteFooter } from '@/components/site/SiteFooter';
import { ThemeSwitch } from '@/components/site/ThemeSwitch';
import { TopicsMenu } from '@/components/site/TopicsMenu';
import { Sketch, sketch } from '@/components/viz/rough';

// A tiny hand-drawn bell for the wordmark.
const BELL = Array.from({ length: 21 }, (_, i) => {
    const x = i * 1.5;
    return [x, 16 - 13 * Math.exp(-((x - 15) ** 2) / 30)] as [number, number];
});

// The server sets each page's title and other head tags (`laravel::head`).
export function SiteLayout({ children }: { children: ReactNode }) {
    return (
        <>
            <div className="paper flex min-h-screen flex-col">
                <TopicsMenu />
                <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6 lg:py-10">
                    {/* Room for the fixed Topics button until the margin beside the page is wide enough. */}
                    <header className="flex items-center gap-3 pl-12 xl:pl-0">
                        <Link href="/" className="flex items-center gap-1.5 text-xl font-bold tracking-tight text-ink">
                            <svg width="30" height="18" aria-hidden="true">
                                <Sketch
                                    drawable={sketch.curve(BELL, { strokeWidth: 2, roughness: 0.6 })}
                                    stroke="series-1"
                                />
                            </svg>
                            gauss.fyi
                        </Link>
                        <div className="ml-auto">
                            <ThemeSwitch />
                        </div>
                    </header>
                    {children}
                </div>
                <SiteFooter />
            </div>
        </>
    );
}
