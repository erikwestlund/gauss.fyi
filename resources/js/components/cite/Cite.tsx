import { REFERENCES, type ReferenceId } from '@/lib/references';

// An inline author-year link to a source, such as "(Yengo et al., 2022)".
export function Cite({ id }: { id: ReferenceId }) {
    const ref = REFERENCES[id];

    return (
        <a
            href={ref.url}
            target="_blank"
            rel="noreferrer"
            title={`${ref.title}. ${ref.venue}.`}
            className="font-mono text-[0.8em] whitespace-nowrap text-ink-3 underline decoration-dotted underline-offset-2 hover:text-ink"
        >
            ({ref.authors}, {ref.year})
        </a>
    );
}

// Full entries for a list of sources, as shown under a walkthrough step.
export function SourceList({ ids }: { ids: ReferenceId[] }) {
    return (
        <div className="flex flex-col gap-1 border-l-2 border-rule pl-3">
            <h3 className="font-mono text-[11px] tracking-wide text-ink-3 uppercase">Sources</h3>
            <ol className="flex flex-col gap-1 text-[13px] leading-snug text-ink-2">
                {ids.map((id) => {
                    const ref = REFERENCES[id];
                    return (
                        <li key={id}>
                            {ref.authors} ({ref.year}). <cite className="not-italic">{ref.title}</cite>. {ref.venue}.{' '}
                            <a
                                href={ref.url}
                                target="_blank"
                                rel="noreferrer"
                                className="break-all text-series-1 underline underline-offset-2"
                            >
                                {'doi' in ref ? `doi:${ref.doi}` : new URL(ref.url).hostname}
                            </a>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}
