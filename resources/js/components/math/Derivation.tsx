import { Tex } from './Tex';

interface Props {
    // One TeX line per step, each with `&=` where the lines should align.
    lines: string[];
    className?: string;
}

// A calculation worked one step per line, with the equals signs lined up.
// Wide lines scroll sideways inside the card instead of widening the page.
export function Derivation({ lines, className = '' }: Props) {
    return (
        <div
            className={`overflow-x-auto rounded-2xl bg-paper-2 px-5 py-4 text-[14px] text-ink sm:text-[16px] ${className}`}
        >
            <Tex display>
                {String.raw`\begin{aligned}` + lines.join(String.raw`\\[8pt]`) + String.raw`\end{aligned}`}
            </Tex>
        </div>
    );
}
