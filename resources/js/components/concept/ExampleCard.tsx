import { ExampleIllustration } from '@/components/viz/ExampleIllustration';
import type { Example } from '@/lib/examples';

interface Props {
    example: Example;
    number: number;
    tilt: string;
    active: boolean;
    onSelect: () => void;
}

export function ExampleCard({ example, number, tilt, active, onSelect }: Props) {
    return (
        <button
            type="button"
            onClick={onSelect}
            aria-pressed={active}
            className={`relative flex flex-col gap-1 rounded-2xl bg-card p-3 text-left shadow-[0_1px_0_rgba(43,33,24,0.06),0_6px_18px_-10px_rgba(43,33,24,0.35)] transition-transform hover:-translate-y-0.5 motion-reduce:transition-none ${active ? 'outline-[2.5px] outline-ink outline-solid' : ''}`}
            style={{ transform: `rotate(${tilt})` }}
        >
            <span className="absolute top-2 right-3 font-mono text-xs text-ink-3">{number}</span>
            <ExampleIllustration id={example.id} />
            <span className="text-lg font-bold tracking-tight text-ink">{example.title}</span>
            <span className="text-[13.5px] leading-snug text-ink-2">{example.scenario}</span>
        </button>
    );
}
