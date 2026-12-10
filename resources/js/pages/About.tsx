import { SiteLayout } from '@/layouts/SiteLayout';

const LINK = 'font-semibold text-ink underline decoration-rule underline-offset-4 hover:decoration-ink';

// What the site is, who made it, and the AI statement (/about#ai-statement).
export default function About() {
    return (
        <SiteLayout>
            <article className="flex max-w-2xl flex-col gap-5 text-[17px] leading-relaxed text-ink-2">
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">
                    About gauss.fyi
                </h1>
                <p>
                    gauss.fyi is a set of interactive walkthroughs of statistical ideas. Each topic explains one idea in
                    steps and runs its simulations in the browser.
                </p>
                <p>
                    gauss.fyi was created by{' '}
                    <a href="https://erik-westlund.academic.page" className={LINK}>
                        Erik Westlund
                    </a>
                    .
                </p>

                <h2 className="mt-4 text-2xl font-bold tracking-tight text-ink">Under construction</h2>
                <p>gauss.fyi is under construction. Pages, wording, and simulations may change.</p>

                <h2 id="ai-statement" className="mt-4 scroll-mt-6 text-2xl font-bold tracking-tight text-ink">
                    AI statement
                </h2>
                <p>
                    gauss.fyi was developed with AI assistance. Large language models wrote and revised much of the code
                    and text.
                </p>
                <p>
                    Every factual claim on the site cites a source. A script checks that each source's link resolves and
                    that the source matches its citation. The statistical engine is tested against established R
                    functions such as <code className="font-mono text-[15px]">lm</code> and{' '}
                    <code className="font-mono text-[15px]">glm</code>. If you find an error, please open an issue in
                    the{' '}
                    <a href="https://github.com/erikwestlund/gauss.fyi" className={LINK}>
                        gauss.fyi repository on GitHub
                    </a>
                    .
                </p>
            </article>
        </SiteLayout>
    );
}
