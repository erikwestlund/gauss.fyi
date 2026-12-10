import { type KeyboardEvent, type PointerEvent, type ReactNode, memo, useMemo, useRef } from 'react';

import { COLUMNS, ROWS, TENTHS } from '@/lib/bayes';

import { Sketch, sketch } from './rough';

export type Group = 'librarians' | 'farmers';

export const GROUP_COLOR: Record<Group, string> = { librarians: 'series-1', farmers: 'series-2' };

interface Props {
    // Columns of ten people in each group.
    librarians: number;
    farmers: number;
    // Tenths of each group who fit the evidence. They fill the bottom rows.
    fitLibrarians: number;
    fitFarmers: number;
    // `groups` draws everyone as an outline, `fit` fills the people who fit
    // the evidence, and `restricted` also fades everyone else.
    show: 'groups' | 'fit' | 'restricted';
    // Moves the divider to leave this many columns of librarians. The total stays the same.
    onDivide?: (librarians: number) => void;
    onFit?: (group: Group, tenths: number) => void;
}

const CELL_W = 26;
const CELL_H = 28;
const LEFT = 38;
const RIGHT = 38;
const TOP = 40;
const BOTTOM = 10;
const GRID_H = ROWS * CELL_H;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// A few hand-drawn variants of one figure, so a grid of hundreds is sketched once.
const BODY: [number, number][] = [
    [6.5, 25.5],
    [9, 14.5],
    [17, 14.5],
    [19.5, 25.5],
];
const VARIANTS = Array.from({ length: 16 }, (_, i) => {
    const outline = { roughness: 0.5, strokeWidth: 1.1, seed: i + 11 };
    const solid = { ...outline, fill: 'solid', fillStyle: 'solid' };

    return {
        head: sketch.circle(13, 8.5, 8, outline),
        headFilled: sketch.circle(13, 8.5, 8, solid),
        body: sketch.polygon(BODY, outline),
        bodyFilled: sketch.polygon(BODY, solid),
    };
});

// One sketched person in a 26 by 28 box: an outline, or filled when they fit the evidence.
export function PersonMark({ group, filled, variant = 0 }: { group: Group; filled: boolean; variant?: number }) {
    const drawn = VARIANTS[variant % VARIANTS.length];
    const color = GROUP_COLOR[group];

    return (
        <>
            <Sketch drawable={filled ? drawn.bodyFilled : drawn.body} stroke={color} fill={color} />
            <Sketch drawable={filled ? drawn.headFilled : drawn.head} stroke={color} fill={color} />
        </>
    );
}

// A person as an inline picture, for legends and labels.
export function PersonIcon({ group, filled, size = 20 }: { group: Group; filled: boolean; size?: number }) {
    return (
        <svg viewBox="0 0 26 28" width={size} height={(size * 28) / 26} className="shrink-0" aria-hidden="true">
            <PersonMark group={group} filled={filled} />
        </svg>
    );
}

interface PersonProps {
    column: number;
    row: number;
    group: Group;
    filled: boolean;
    faded: boolean;
}

const Person = memo(function Person({ column, row, group, filled, faded }: PersonProps) {
    return (
        <g
            transform={`translate(${LEFT + column * CELL_W} ${TOP + row * CELL_H})`}
            className={`transition-opacity duration-300 motion-reduce:transition-none ${faded ? 'opacity-15' : ''}`}
        >
            <PersonMark group={group} filled={filled} variant={column * 7 + row * 3} />
        </g>
    );
});

// A population as a grid of people. Librarians fill the columns on the left
// and farmers the columns on the right, so the divider's position is the
// prior. The people who fit the evidence fill the bottom rows of each group,
// so each group's filled height is its likelihood. The divider and the two
// heights are sliders: they drag, and they move with the arrow keys.
export function BayesGrid(props: Props) {
    const { librarians, farmers, fitLibrarians, fitFarmers, show, onDivide, onFit } = props;
    const svg = useRef<SVGSVGElement>(null);
    const columns = librarians + farmers;
    const width = LEFT + columns * CELL_W + RIGHT;
    const height = TOP + GRID_H + BOTTOM;
    const dividerX = LEFT + librarians * CELL_W;
    const fitY = (tenths: number) => TOP + (ROWS - tenths) * CELL_H;

    // The pointer's position in the drawing's own units.
    const pointOf = (event: PointerEvent) => {
        const box = svg.current?.getBoundingClientRect();
        if (!box || box.width === 0) return { x: 0, y: 0 };
        const scale = width / box.width;

        return { x: (event.clientX - box.left) * scale, y: (event.clientY - box.top) * scale };
    };

    // The divider keeps both groups within their limits.
    const minLibrarians = Math.max(COLUMNS.min, columns - COLUMNS.max);
    const maxLibrarians = Math.min(COLUMNS.max, columns - COLUMNS.min);
    const divide = (next: number) => onDivide?.(clamp(Math.round(next), minLibrarians, maxLibrarians));
    const fit = (group: Group, next: number) => onFit?.(group, clamp(Math.round(next), TENTHS.min, TENTHS.max));

    const people = useMemo(
        () => Array.from({ length: columns * ROWS }, (_, i) => ({ column: Math.floor(i / ROWS), row: i % ROWS })),
        [columns],
    );

    const regions = useMemo(
        () =>
            (
                [
                    ['librarians', LEFT, librarians * CELL_W, fitLibrarians],
                    ['farmers', dividerX, farmers * CELL_W, fitFarmers],
                ] as [Group, number, number, number][]
            ).map(([group, x, w, tenths]) => ({
                group,
                x,
                w,
                y: fitY(tenths),
                h: tenths * CELL_H,
                outline: sketch.rectangle(x + 1.5, fitY(tenths) + 1, w - 3, tenths * CELL_H - 2, {
                    roughness: 0.7,
                    strokeWidth: 1.6,
                    seed: 5,
                }),
            })),
        // fitY only depends on constants.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [librarians, farmers, fitLibrarians, fitFarmers, dividerX],
    );

    const divider = useMemo(
        () =>
            sketch.line(dividerX, TOP - 12, dividerX, TOP + GRID_H + 6, { roughness: 0.6, strokeWidth: 2.2, seed: 3 }),
        [dividerX],
    );

    const total = columns * ROWS;
    const summary =
        show === 'groups'
            ? `A grid of ${total} people: ${librarians * ROWS} librarians on the left and ${farmers * ROWS} farmers on the right.`
            : `A grid of ${total} people: ${librarians * ROWS} librarians on the left and ${farmers * ROWS} farmers on the right. ${librarians * fitLibrarians} librarians and ${farmers * fitFarmers} farmers fit the description.`;

    return (
        <svg
            ref={svg}
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full select-none"
            style={{ maxWidth: width }}
            role="group"
            aria-label={summary}
        >
            {show !== 'groups' &&
                regions.map(({ group, x, y, w, h, outline }) => (
                    <g key={group}>
                        <rect
                            x={x}
                            y={y}
                            width={w}
                            height={h}
                            className={`fill-${GROUP_COLOR[group]}`}
                            fillOpacity={0.13}
                        />
                        <Sketch drawable={outline} stroke={GROUP_COLOR[group]} />
                    </g>
                ))}

            {people.map(({ column, row }) => {
                const group: Group = column < librarians ? 'librarians' : 'farmers';
                const fits = row >= ROWS - (group === 'librarians' ? fitLibrarians : fitFarmers);

                return (
                    <Person
                        key={`${column}-${row}`}
                        column={column}
                        row={row}
                        group={group}
                        filled={show !== 'groups' && fits}
                        faded={show === 'restricted' && !fits}
                    />
                );
            })}

            {show !== 'groups' &&
                onFit &&
                regions.map(({ group, x, w, y }) => {
                    const tenths = group === 'librarians' ? fitLibrarians : fitFarmers;
                    const handleX = group === 'librarians' ? LEFT - 19 : width - RIGHT + 19;

                    return (
                        <Handle
                            key={group}
                            label={`${group === 'librarians' ? 'Librarians' : 'Farmers'} who fit the description`}
                            orientation="vertical"
                            min={TENTHS.min * 10}
                            max={TENTHS.max * 10}
                            now={tenths * 10}
                            text={`${tenths * 10}% of ${group} fit the description`}
                            onStep={(steps) => fit(group, tenths + steps)}
                            onEnd={(end) => fit(group, end < 0 ? TENTHS.min : TENTHS.max)}
                            onDrag={(event) => fit(group, (TOP + GRID_H - pointOf(event).y) / CELL_H)}
                        >
                            {/* Wide enough to grab anywhere along the top of the filled rows. */}
                            <rect x={Math.min(x, handleX)} y={y - 9} width={w + 19} height={18} fill="transparent" />
                            <circle cx={handleX} cy={y} r={17} fill="transparent" />
                            <line
                                x1={handleX}
                                y1={y}
                                x2={group === 'librarians' ? x : x + w}
                                y2={y}
                                strokeWidth={1.6}
                                className={`stroke-${GROUP_COLOR[group]}`}
                            />
                            <Knob x={handleX} y={y} color={GROUP_COLOR[group]} vertical />
                        </Handle>
                    );
                })}

            <Sketch drawable={divider} />
            {onDivide && (
                <Handle
                    label="Librarians"
                    orientation="horizontal"
                    min={minLibrarians * ROWS}
                    max={maxLibrarians * ROWS}
                    now={librarians * ROWS}
                    text={`${librarians * ROWS} librarians and ${farmers * ROWS} farmers`}
                    onStep={(steps) => divide(librarians + steps)}
                    onEnd={(end) => divide(end < 0 ? minLibrarians : maxLibrarians)}
                    onDrag={(event) => divide((pointOf(event).x - LEFT) / CELL_W)}
                >
                    <rect x={dividerX - 9} y={TOP - 12} width={18} height={GRID_H + 18} fill="transparent" />
                    <circle cx={dividerX} cy={TOP - 22} r={17} fill="transparent" />
                    <Knob x={dividerX} y={TOP - 22} color="ink" />
                </Handle>
            )}
        </svg>
    );
}

interface HandleProps {
    label: string;
    orientation: 'horizontal' | 'vertical';
    min: number;
    max: number;
    now: number;
    text: string;
    // Arrow keys move one step. Home and End jump to the lowest and highest values.
    onStep: (steps: number) => void;
    onEnd: (end: -1 | 1) => void;
    onDrag: (event: PointerEvent) => void;
    children: ReactNode;
}

// A slider drawn inside the figure: it drags with a pointer and moves with the keyboard.
function Handle({ label, orientation, min, max, now, text, onStep, onEnd, onDrag, children }: HandleProps) {
    const onKeyDown = (event: KeyboardEvent) => {
        const steps: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
        if (event.key in steps) onStep(steps[event.key]);
        else if (event.key === 'Home') onEnd(-1);
        else if (event.key === 'End') onEnd(1);
        else return;
        event.preventDefault();
    };

    return (
        <g
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-orientation={orientation}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={now}
            aria-valuetext={text}
            onKeyDown={onKeyDown}
            onPointerDown={(event) => {
                onDrag(event);
                // Capture keeps the drag going when the pointer leaves the handle.
                try {
                    event.currentTarget.setPointerCapture(event.pointerId);
                } catch {
                    // A pointer that is already gone cannot be captured. The press itself still counted.
                }
            }}
            onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) onDrag(event);
            }}
            className={`touch-none ${orientation === 'horizontal' ? 'cursor-ew-resize' : 'cursor-ns-resize'}`}
        >
            {children}
        </g>
    );
}

// The round grip of a handle, with two arrowheads along its direction of travel.
function Knob({ x, y, color, vertical = false }: { x: number; y: number; color: string; vertical?: boolean }) {
    return (
        <g transform={`translate(${x} ${y}) ${vertical ? 'rotate(90)' : ''}`}>
            <circle r={11} strokeWidth={2} className={`fill-card stroke-${color}`} />
            <path
                d="M -3 -4 L -7 0 L -3 4 M 3 -4 L 7 0 L 3 4"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`fill-none stroke-${color}`}
            />
        </g>
    );
}
