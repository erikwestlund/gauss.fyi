import { type ReactNode, useEffect, useRef, useState } from 'react';

import { Stepper } from '@/components/controls/Stepper';
import { Tex } from '@/components/math/Tex';
import { Sketch, sketch } from '@/components/viz/rough';
import { useWidth } from '@/components/viz/useWidth';
import {
    type Analysis,
    type Coefficients,
    type Fit,
    type Marginal,
    type Study,
    TERMS,
    cleanCoefficient,
    fixed,
} from '@/lib/marginal';

const cell = 'px-2.5 py-1 text-right font-mono tabular-nums';
const head = 'px-2.5 py-1.5 text-right font-semibold';

// A number for TeX: fixed places, with negative values in parentheses when asked.
export function tex(value: number, places: number, wrap = false): string {
    const text = value.toFixed(places);

    return wrap && value < 0 ? `(${text})` : text;
}

export function Card({ children }: { children: ReactNode }) {
    return (
        <div className="flex flex-col gap-2 rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2">{children}</div>
    );
}

// Display math that scrolls sideways on a narrow screen instead of overflowing the page.
export function Formula({ children }: { children: string }) {
    return (
        <div className="overflow-x-auto overflow-y-hidden py-0.5 text-[15px] text-ink sm:text-[16px]">
            <Tex display>{children}</Tex>
        </div>
    );
}

interface TruthProps {
    truth: Coefficients;
    onChange: (truth: Coefficients) => void;
}

// The true coefficients that generate the outcomes, each in a number field.
export function TruthTable({ truth, onChange }: TruthProps) {
    return (
        <table className="w-full text-[14px] text-ink-2">
            <caption className="pb-2 text-left font-semibold text-ink">True coefficients</caption>
            <thead className="border-b border-rule text-ink">
                <tr>
                    <th scope="col" className="py-1.5 pr-2 text-left font-semibold">
                        Term
                    </th>
                    <th scope="col" className={head}>
                        Symbol
                    </th>
                    <th scope="col" className={head}>
                        True value
                    </th>
                </tr>
            </thead>
            <tbody>
                {TERMS.map((term, i) => (
                    <tr key={term.id} className="border-b border-rule/50">
                        <th scope="row" className="py-1 pr-2 text-left font-normal">
                            {term.name}
                        </th>
                        <td className={cell}>
                            <Tex>{term.tex}</Tex>
                        </td>
                        <td className="py-1 pl-2.5 text-right">
                            <CoefficientInput
                                term={i}
                                value={truth[i]}
                                onChange={(value) =>
                                    onChange(truth.map((b, j) => (j === i ? value : b)) as Coefficients)
                                }
                            />
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

interface InputProps {
    term: number;
    value: number;
    onChange: (value: number) => void;
}

// A number field that accepts partial typing ("-", "0.") and applies each
// complete number within the term's range.
function CoefficientInput({ term, value, onChange }: InputProps) {
    const { name, min, max, step } = TERMS[term];
    const places = step < 0.1 ? 2 : 1;
    const [text, setText] = useState(value.toFixed(places));

    useEffect(() => {
        setText((current) => (Number(current) === value ? current : value.toFixed(places)));
    }, [value, places]);

    return (
        <input
            type="number"
            aria-label={`True coefficient: ${name}`}
            min={min}
            max={max}
            step={step}
            value={text}
            onChange={(event) => {
                setText(event.target.value);
                const parsed = Number(event.target.value);
                if (event.target.value !== '' && Number.isFinite(parsed)) onChange(cleanCoefficient(term, parsed));
            }}
            onBlur={() => setText(value.toFixed(places))}
            className="w-24 rounded-lg border-2 border-rule bg-card px-2 py-0.5 text-right font-mono text-ink tabular-nums focus:border-ink"
        />
    );
}

// Each coefficient's true value beside its estimate and standard error.
export function CoefficientTable({ truth, fit }: { truth: Coefficients; fit: Fit }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-[14px] text-ink-2">
                <caption className="sr-only">True and estimated coefficients of the logistic regression</caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th scope="col" className="py-1.5 pr-2 text-left font-semibold">
                            Term
                        </th>
                        <th scope="col" className={head}>
                            True
                        </th>
                        <th scope="col" className={head}>
                            Estimate
                        </th>
                        <th scope="col" className={head}>
                            Standard error
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {TERMS.map((term, i) => (
                        <tr key={term.id} className="border-b border-rule/50">
                            <th scope="row" className="py-1 pr-2 text-left font-normal">
                                {term.name}{' '}
                                <span className="text-ink-3">
                                    <Tex>{term.tex}</Tex>
                                </span>
                            </th>
                            <td className={cell}>{fixed(truth[i], term.digits)}</td>
                            <td className={`${cell} text-ink`}>{fixed(fit.coefficients[i], term.digits)}</td>
                            <td className={cell}>{fixed(fit.standardErrors[i], term.digits)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

interface PeopleProps {
    study: Study;
    selected: number;
    onSelect: (person: number) => void;
    // Adds each person's two predictions and their difference.
    analysis?: Analysis;
    // Adds each person's weight in the target population.
    weights?: Float64Array;
}

// Every person in the data, one per row. A click on a row selects the person,
// and so does Enter or Space on the row's button.
export function PeopleTable({ study, selected, onSelect, analysis, weights }: PeopleProps) {
    const container = useRef<HTMLDivElement>(null);
    const row = useRef<HTMLTableRowElement>(null);

    // Keep the selected row in view within the table, without scrolling the page.
    useEffect(() => {
        const box = container.current;
        const element = row.current;
        if (!box || !element) return;
        const top = element.offsetTop - 34;
        const bottom = element.offsetTop + element.offsetHeight;
        if (top < box.scrollTop) box.scrollTop = top;
        else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
    }, [selected, study]);

    return (
        <div
            ref={container}
            className="relative max-h-80 overflow-auto rounded-xl border border-rule"
            tabIndex={-1}
            role="region"
            aria-label="The simulated people"
        >
            <table className="w-full text-[13px] text-ink-2">
                <caption className="sr-only">
                    Each row lists one simulated person. Select a row to choose that person.
                </caption>
                <thead className="sticky top-0 z-10 bg-paper-2 text-ink">
                    <tr>
                        <th scope="col" className="px-2.5 py-1.5 text-left font-semibold">
                            Person
                        </th>
                        <th scope="col" className={head}>
                            Age
                        </th>
                        <th scope="col" className="px-2.5 py-1.5 text-left font-semibold">
                            Sex
                        </th>
                        <th scope="col" className={head}>
                            Treated
                        </th>
                        <th scope="col" className={head}>
                            Recovered
                        </th>
                        {analysis && (
                            <>
                                <th scope="col" className={head}>
                                    Risk if untreated
                                </th>
                                <th scope="col" className={head}>
                                    Risk if treated
                                </th>
                                <th scope="col" className={head}>
                                    Difference
                                </th>
                            </>
                        )}
                        {weights && (
                            <th scope="col" className={head}>
                                Weight
                            </th>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {Array.from({ length: study.n }, (_, i) => {
                        const chosen = i === selected;

                        return (
                            <tr
                                key={i}
                                ref={chosen ? row : undefined}
                                onClick={() => onSelect(i)}
                                className={`cursor-pointer border-t border-rule/50 ${chosen ? 'bg-gold/25 text-ink' : 'hover:bg-paper-2/70'}`}
                            >
                                <th scope="row" className="px-2.5 py-0.5 text-left font-normal">
                                    <button
                                        type="button"
                                        className="rounded font-mono tabular-nums underline decoration-dotted underline-offset-2"
                                        aria-pressed={chosen}
                                        aria-label={`Select person ${i + 1}`}
                                    >
                                        {i + 1}
                                    </button>
                                </th>
                                <td className={cell}>{study.age[i]}</td>
                                <td className="px-2.5 py-0.5 text-left">{study.female[i] ? 'Female' : 'Male'}</td>
                                <td className={cell}>{study.treated[i]}</td>
                                <td className={cell}>{study.recovered[i]}</td>
                                {analysis && (
                                    <>
                                        <td className={cell}>{fixed(analysis.risk0[i], 3)}</td>
                                        <td className={cell}>{fixed(analysis.risk1[i], 3)}</td>
                                        <td className={cell}>{fixed(analysis.risk1[i] - analysis.risk0[i], 3)}</td>
                                    </>
                                )}
                                {weights && <td className={cell}>{fixed(weights[i], 2)}</td>}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

interface PersonControlsProps {
    n: number;
    selected: number;
    onSelect: (person: number) => void;
}

// Picks a person at random, or steps to the next or previous one.
export function PersonControls({ n, selected, onSelect }: PersonControlsProps) {
    const another = () => {
        if (n < 2) return;
        const next = Math.floor(Math.random() * (n - 1));
        onSelect(next >= selected ? next + 1 : next);
    };

    return (
        <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" className="btn btn-primary" onClick={another}>
                Take another person
            </button>
            <Stepper
                label="Person"
                value={(selected + 1).toLocaleString()}
                onDecrease={() => onSelect(selected - 1)}
                onIncrease={() => onSelect(selected + 1)}
                canDecrease={selected > 0}
                canIncrease={selected < n - 1}
                decreaseLabel="Previous person"
                increaseLabel="Next person"
            />
        </div>
    );
}

interface ChipsProps<T extends string> {
    label: string;
    options: { id: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
}

// A labeled row of choices, one of which is pressed.
export function Chips<T extends string>({ label, options, value, onChange }: ChipsProps<T>) {
    return (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
            <span className="pr-1 text-sm font-semibold text-ink-2">{label}</span>
            {options.map((option) => (
                <button
                    key={option.id}
                    type="button"
                    aria-pressed={option.id === value}
                    onClick={() => onChange(option.id)}
                    className={`rounded-full border-2 px-3 py-0.5 text-sm font-semibold ${option.id === value ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3'}`}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

// One group of people in the two-way table: its size and how many recovered.
export interface Group {
    label: string;
    people: number;
    recovered: number;
}

// The joint distribution of recovery and a grouping variable, with its margins.
export function JointTable({ groups, variable, n }: { groups: Group[]; variable: string; n: number }) {
    const recovered = groups.reduce((sum, group) => sum + group.recovered, 0);
    const share = (count: number) => (
        <>
            <span className="text-ink">{fixed(count / n, 3)}</span>{' '}
            <span className="text-ink-3">({count.toLocaleString()})</span>
        </>
    );
    const conditional = (count: number, total: number) => (
        <>
            <span className="text-ink">{fixed(total > 0 ? count / total : 0, 3)}</span>{' '}
            <span className="text-ink-3">
                ({count.toLocaleString()}/{total.toLocaleString()})
            </span>
        </>
    );
    const margin = 'bg-paper-2';

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2">
                    Each cell shows the share of the {n.toLocaleString()} people and its count in parentheses. The last
                    column shows the conditional probability of recovery within each row.
                </caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th scope="col" className="py-1.5 pr-3 text-left font-semibold">
                            {variable}
                        </th>
                        <th scope="col" className={head}>
                            Recovered
                        </th>
                        <th scope="col" className={head}>
                            Did not recover
                        </th>
                        <th scope="col" className={`${head} ${margin}`}>
                            Total
                        </th>
                        <th scope="col" className={`${head} border-l border-rule`}>
                            <Tex>{String.raw`P(Y=1 \mid Z)`}</Tex>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {groups.map((group) => (
                        <tr key={group.label} className="border-b border-rule/50">
                            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                                {group.label}
                            </th>
                            <td className={cell}>{share(group.recovered)}</td>
                            <td className={cell}>{share(group.people - group.recovered)}</td>
                            <td className={`${cell} ${margin}`}>{share(group.people)}</td>
                            <td className={`${cell} border-l border-rule`}>
                                {conditional(group.recovered, group.people)}
                            </td>
                        </tr>
                    ))}
                    <tr className={margin}>
                        <th scope="row" className="py-1.5 pr-3 pl-2 text-left font-semibold text-ink">
                            Total
                        </th>
                        <td className={cell}>{share(recovered)}</td>
                        <td className={cell}>{share(n - recovered)}</td>
                        <td className={cell}>{share(n)}</td>
                        <td className={`${cell} border-l border-rule`}>{conditional(recovered, n)}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    );
}

const MOSAIC_HEIGHT = 230;

// The two-way table as areas. Each group's column is as wide as the group's
// share of the people, and its shaded part is the share of the group that
// recovered. The last column is everyone together.
export function Mosaic({ groups, n }: { groups: Group[]; n: number }) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const top = 22;
    const base = MOSAIC_HEIGHT - 40;
    const everyone = Math.min(120, width * 0.22);
    const gap = 10;
    const left = 4;
    const groupsWidth = width - everyone - 46 - left - gap * (groups.length - 1);
    const recovered = groups.reduce((sum, group) => sum + group.recovered, 0);

    let cursor = left;
    const columns = groups.map((group) => {
        const column = { ...group, x: cursor, width: (groupsWidth * group.people) / n, tone: 'series-1' };
        cursor += column.width + gap;

        return column;
    });
    const all = [
        ...columns,
        { label: 'Everyone', people: n, recovered, x: width - everyone - 4, width: everyone, tone: 'series-2' },
    ];

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={MOSAIC_HEIGHT}
                role="img"
                aria-label={`${groups
                    .map(
                        (group) =>
                            `${group.label} make up ${fixed(group.people / n, 3)} of the people and ${fixed(group.recovered / group.people, 3)} of that group recovered.`,
                    )
                    .join(' ')} Overall ${fixed(recovered / n, 3)} of the people recovered.`}
            >
                {all.map((column, i) => {
                    const risk = column.people ? column.recovered / column.people : 0;
                    const filled = (base - top) * risk;

                    return (
                        <g key={column.label}>
                            {filled > 1 && (
                                <Sketch
                                    drawable={sketch.rectangle(column.x, base - filled, column.width, filled, {
                                        fill: 'fill',
                                        fillStyle: 'hachure',
                                        hachureGap: 7,
                                        fillWeight: 1.6,
                                        strokeWidth: 0.1,
                                        roughness: 0.6,
                                        seed: i + 21,
                                    })}
                                    stroke={column.tone}
                                    fill={column.tone}
                                />
                            )}
                            <Sketch
                                drawable={sketch.rectangle(column.x, top, column.width, base - top, {
                                    strokeWidth: 1.8,
                                    roughness: 0.6,
                                    seed: i + 31,
                                })}
                            />
                            <text
                                x={column.x + column.width / 2}
                                y={base - filled - 7}
                                textAnchor="middle"
                                className="fill-ink stroke-card font-mono text-[12px] font-semibold [paint-order:stroke]"
                                strokeWidth={4}
                            >
                                {fixed(risk, 3)}
                            </text>
                            <text
                                x={column.x + column.width / 2}
                                y={base + 16}
                                textAnchor="middle"
                                className="fill-ink font-mono text-[12px]"
                            >
                                {column.label}
                            </text>
                            <text
                                x={column.x + column.width / 2}
                                y={base + 31}
                                textAnchor="middle"
                                className="fill-ink-2 font-mono text-[11px]"
                            >
                                {i < columns.length ? `share ${fixed(column.people / n, 3)}` : 'marginal'}
                            </text>
                        </g>
                    );
                })}
                <text x={left} y={12} className="fill-ink-2 font-mono text-[11px]">
                    shaded: share that recovered
                </text>
                <text
                    x={width - everyone - 4 - 23}
                    y={(top + base) / 2 + 6}
                    textAnchor="middle"
                    className="fill-ink-2 font-mono text-[18px]"
                    aria-hidden="true"
                >
                    →
                </text>
            </svg>
        </div>
    );
}

interface QuantityRow {
    label: string;
    values: (number | string)[];
    places?: number;
}

// Quantities in rows and their versions (estimate, true value, …) in columns.
export function QuantityTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: QuantityRow[] }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2">{caption}</caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th scope="col" className="py-1.5 pr-3 text-left font-semibold">
                            Quantity
                        </th>
                        {columns.map((column) => (
                            <th key={column} scope="col" className={head}>
                                {column}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.label} className="border-b border-rule/50">
                            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                                {row.label}
                            </th>
                            {row.values.map((value, i) => (
                                <td key={i} className={`${cell} ${i === 0 ? 'text-ink' : ''}`}>
                                    {typeof value === 'number' ? fixed(value, row.places ?? 3) : value}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// The rows every marginal table shares: the two risks and the three contrasts.
export function marginalRows(...versions: Marginal[]): QuantityRow[] {
    return [
        { label: 'Marginal risk if untreated', values: versions.map((m) => m.risk0) },
        { label: 'Marginal risk if treated', values: versions.map((m) => m.risk1) },
        { label: 'Marginal risk difference', values: versions.map((m) => m.difference) },
        { label: 'Marginal risk ratio', values: versions.map((m) => m.ratio), places: 2 },
        { label: 'Marginal odds ratio', values: versions.map((m) => m.oddsRatio), places: 2 },
    ];
}
