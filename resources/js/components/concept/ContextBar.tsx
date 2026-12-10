// A slim bar of plain facts about what the figures show: the data, the unit,
// the sample size, what one dot stands for. It sits at the top of a
// walkthrough's panel and stays in view while the reader scrolls through that
// panel. The panel must be the bar's parent. A page that uses it sets
// --walkthrough-top and --walkthrough-scroll-top around its Walkthrough, so the
// step list and a scrolled-to heading sit below the bar.
export interface ContextFact {
    // A short name for the fact, read out before it by screen readers.
    name: string;
    value: string;
}

export function ContextBar({ facts }: { facts: ContextFact[] }) {
    return (
        <dl
            aria-label="Chart summary"
            className="sticky top-0 z-10 -mx-4 -mt-4 flex flex-wrap gap-x-4 gap-y-0.5 rounded-t-3xl border-b border-rule bg-card/95 px-4 py-2 font-mono text-[11px] leading-snug text-ink-2 backdrop-blur-sm sm:-mx-5 sm:-mt-5 sm:px-5"
        >
            {facts.map((fact) => (
                <div key={fact.name} className="flex">
                    <dt className="sr-only">{fact.name}</dt>
                    <dd>{fact.value}</dd>
                </div>
            ))}
        </dl>
    );
}
