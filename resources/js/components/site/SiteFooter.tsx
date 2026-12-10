import { Link } from '@inertiajs/react';

import { Sketch, sketch } from '@/components/viz/rough';

// The site, its author, and the AI statement on the left; the site's status on the right.
const BELL = Array.from({ length: 21 }, (_, i) => {
    const x = i * 1.5;
    return [x, 16 - 13 * Math.exp(-((x - 15) ** 2) / 30)] as [number, number];
});
const NAME = 'font-semibold text-ink underline decoration-rule underline-offset-4 hover:decoration-ink';
const ICON = 'grid size-7 place-items-center rounded-full text-ink-2 hover:bg-paper-2 hover:text-ink';

// Brand marks: GitHub's Octocat mark and Bluesky's butterfly. Heroicons has no brand logos.
const GITHUB =
    'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z';
const BLUESKY =
    'M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z';

export function SiteFooter() {
    return (
        <footer className="mt-16 border-t border-rule bg-paper-2/60">
            <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex flex-col gap-3 text-sm text-ink-2">
                    <Link href="/" className="flex items-center gap-1.5 text-base font-bold tracking-tight text-ink">
                        <svg width="26" height="16" viewBox="0 0 30 18" aria-hidden="true">
                            <Sketch
                                drawable={sketch.curve(BELL, { strokeWidth: 2, roughness: 0.6 })}
                                stroke="series-1"
                            />
                        </svg>
                        gauss.fyi
                    </Link>
                    <p className="max-w-md">
                        gauss.fyi is a set of interactive walkthroughs and explainers of statistical concepts. It
                        combines statistical computation that runs in the browser with visualizations built with D3.js.
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                            Created by{' '}
                            <a href="https://erik-westlund.academic.page" className={NAME}>
                                Erik Westlund
                            </a>
                            .
                        </span>
                        <span className="flex items-center gap-0.5">
                            <a
                                href="https://github.com/erikwestlund"
                                aria-label="Erik Westlund on GitHub"
                                title="GitHub"
                                className={ICON}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="0 0 16 16"
                                    aria-hidden="true"
                                    className="fill-current"
                                >
                                    <path d={GITHUB} />
                                </svg>
                            </a>
                            <a
                                href="https://bsky.app/profile/erik-westlund.academic.page"
                                aria-label="Erik Westlund on Bluesky"
                                title="Bluesky"
                                className={ICON}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="0 0 24 24"
                                    aria-hidden="true"
                                    className="fill-current"
                                >
                                    <path d={BLUESKY} />
                                </svg>
                            </a>
                        </span>
                    </div>
                    <p>
                        <Link href="/about" className={NAME}>
                            About gauss.fyi
                        </Link>
                    </p>
                    <p>
                        Developed with AI assistance.{' '}
                        <Link href="/about#ai-statement" className={NAME}>
                            AI statement
                        </Link>
                        .
                    </p>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-center">
                    <img src="/images/under-construction.gif" alt="" width={64} height={64} className="rounded-lg" />
                    <p className="font-semibold text-ink">gauss.fyi is Under Construction!</p>
                </div>
            </div>
        </footer>
    );
}
