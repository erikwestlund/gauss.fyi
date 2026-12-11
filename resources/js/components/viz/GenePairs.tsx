interface Props {
    // One entry per copy, two per gene: positive for the taller version, negative for the shorter.
    copies: number[];
}

// Each gene as a pair of beans: the copy from one parent and the copy from the other.
export function GenePairs({ copies }: Props) {
    const pairs = Array.from({ length: Math.floor(copies.length / 2) }, (_, i) => [copies[2 * i], copies[2 * i + 1]]);

    return (
        <ol className="flex flex-wrap gap-1.5" aria-label="Genes, two copies each">
            {pairs.map(([a, b], i) => (
                <li
                    key={i}
                    className="flex gap-0.5 rounded-full border border-rule bg-card px-1 py-0.5"
                    aria-label={`Gene ${i + 1}: ${count(a, b)} tall-linked ${count(a, b) === 1 ? 'allele' : 'alleles'}`}
                >
                    <Bean taller={a > 0} />
                    <Bean taller={b > 0} />
                </li>
            ))}
        </ol>
    );
}

export function Bean({ taller, size = 'sm' }: { taller: boolean; size?: 'sm' | 'lg' }) {
    const dimensions = size === 'lg' ? 'h-9 w-7 text-base' : 'h-5 w-4 text-[10px]';

    return (
        <span
            aria-hidden="true"
            className={`grid place-items-center rounded-[50%_50%_46%_46%] border-2 border-ink font-mono font-semibold ${dimensions} ${taller ? 'bg-series-3 text-white' : 'bg-card text-ink-3'}`}
        >
            {taller ? '+' : '−'}
        </span>
    );
}

function count(a: number, b: number): number {
    return (a > 0 ? 1 : 0) + (b > 0 ? 1 : 0);
}
