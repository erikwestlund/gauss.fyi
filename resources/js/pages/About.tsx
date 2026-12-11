import { SiteLayout } from '@/layouts/SiteLayout';

const LINK = 'font-semibold text-ink underline decoration-rule underline-offset-4 hover:decoration-ink';
const CODE = 'font-mono text-[15px]';

// What the site is, who made it, and the AI statement (/about#ai-statement).
export default function About() {
    return (
        <SiteLayout>
            <article className="flex max-w-2xl flex-col gap-5 text-[17px] leading-relaxed text-ink-2">
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">
                    About gauss.fyi
                </h1>
                <p>
                    gauss.fyi is a set of interactive walkthroughs and explainers of statistical concepts. Each page
                    answers one question in steps. It combines statistical computation that runs in the browser with
                    visualizations built with D3.js.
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
                    Large language models were used to write the code for this web site and all the simulations and
                    explorations in it. AI tools made creating complex and interactive visuals possible. Without them, I
                    would personally never have the time to produce them; in some cases, I question whether I’d have the
                    ability. A goal of this web site is to show that AI tools can allow teachers to create ambitious,
                    interactive, and fun explorations of topics that would otherwise be out of reach.
                </p>
                <p>
                    AI was used to generate the starting point for some of the writing on this site. In all cases, I
                    have carefully reviewed this text. In nearly all cases the text itself is edited and reworked to
                    meet my standards.
                </p>
                <p>
                    I try to cite a source for every factual claim outside statistical methodology. These sources are
                    all systematically verified. If I have made a mistake when citing a source or misinterpreted any
                    paper, please{' '}
                    <a href="mailto:erik@pequod.sh" className={LINK}>
                        let me know
                    </a>
                    .
                </p>

                <h2 id="tech-stack" className="mt-4 scroll-mt-6 text-2xl font-bold tracking-tight text-ink">
                    Tech stack
                </h2>
                <ul className="flex list-disc flex-col gap-2 pl-5">
                    <li>
                        <strong className="text-ink">Simulations:</strong> a statistics engine written in Rust and
                        compiled to WebAssembly. Every simulation runs in the reader's browser. Large runs use a
                        background worker. The engine uses the <code className={CODE}>rand</code> and{' '}
                        <code className={CODE}>statrs</code> crates.
                    </li>
                    <li>
                        <strong className="text-ink">Web framework:</strong> Laravel for Rust.
                    </li>
                    <li>
                        <strong className="text-ink">Server:</strong> nginx.
                    </li>
                    <li>
                        <strong className="text-ink">Pages:</strong> React and TypeScript through Inertia. Pages render
                        on the server and then in the browser. Styling is Tailwind CSS.
                    </li>
                    <li>
                        <strong className="text-ink">Charts and math:</strong> hand-drawn shapes from rough.js, scales
                        from D3, and equations typeset with KaTeX.
                    </li>
                    <li>
                        <strong className="text-ink">Source:</strong> the code is in the{' '}
                        <a href="https://github.com/gauss-fyi/gauss.fyi" className={LINK}>
                            gauss.fyi repository on GitHub
                        </a>{' '}
                        under the MIT license.
                    </li>
                </ul>
            </article>
        </SiteLayout>
    );
}
