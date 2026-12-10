// A slim bar of plain facts about what the figures show: the data, the unit,
// the sample size, what one dot stands for. Pass it to Walkthrough as `bar`: it
// sits at the top of the step column and stays in view while the reader scrolls
// through that column.
export interface ContextFact {
    // A short name for the fact, read out before it by screen readers.
    name: string;
    value: string;
}

export function ContextBar({ facts }: { facts: ContextFact[] }) {
    return (
        <dl
            aria-label="Chart summary"
            className="sticky top-0 z-10 flex flex-wrap gap-x-4 gap-y-0.5 border-b border-rule bg-card/95 py-2 font-mono text-[11px] leading-snug text-ink-2 backdrop-blur-sm"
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
