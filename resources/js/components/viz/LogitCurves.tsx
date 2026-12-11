import { useMemo } from 'react';

import {
    ETA,
    type Line,
    type Noise,
    fixed,
    formatOdds,
    logOddsAt,
    logistic,
    logisticDensity,
    probabilityAt,
} from '@/lib/logit';
import { DistKind, type Stats } from '@/lib/stats';

import { Axes, Curve, Dot, type Frame, Readout, Segment, Track, clipLine, frame, grid, stepValue } from './chart';
import { useWidth } from './useWidth';

const PROBABILITY_TICKS = [0, 0.25, 0.5, 0.75, 1];
const signed = (value: number, places = 0) => fixed(value, places);

// A label beside a point, flipped to the other side near the chart's right edge.
function PointLabel({
    f,
    x,
    y,
    text,
    tone = 'fill-ink',
}: {
    f: Frame;
    x: number;
    y: number;
    text: string;
    tone?: string;
}) {
    const flip = x + 12 + text.length * 7.3 > f.right;

    return (
        <text
            x={x + (flip ? -12 : 12)}
            y={Math.max(f.top + 12, y - 10)}
            textAnchor={flip ? 'end' : 'start'}
            className={`${tone} font-mono text-[12px] font-bold`}
        >
            {text}
        </text>
    );
}

interface LogisticCurveProps {
    eta: number;
    onChange: (eta: number) => void;
}

// The logistic function, with a point that a drag or the arrow keys move along it.
export function LogisticCurve({ eta, onChange }: LogisticCurveProps) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const height = 300;
    const f = frame(width, height, [ETA.min, ETA.max], [0, 1]);
    const p = logistic(eta);
    const curve = useMemo(
        () => grid(ETA.min, ETA.max, 57).map((value): [number, number] => [f.x(value), f.y(logistic(value))]),
        // The frame depends only on the width.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [width],
    );

    return (
        <figure className="flex flex-col gap-3">
            <div ref={ref} className="relative" style={{ height }}>
                <svg
                    width={width}
                    height={height}
                    className="absolute inset-0"
                    role="img"
                    aria-label={`The logistic function is an S-shaped curve from 0 to 1. At log-odds ${fixed(eta, 1)} the probability is ${p.toFixed(4)}.`}
                >
                    <Axes
                        frame={f}
                        xTicks={[-6, -4, -2, 0, 2, 4, 6]}
                        yTicks={PROBABILITY_TICKS}
                        xLabel="log-odds η"
                        yLabel="probability p"
                        formatX={signed}
                        rules={[0.5, 1]}
                    />
                    <Curve points={curve} stroke="series-1" />
                    <Segment from={[f.x(eta), f.bottom]} to={[f.x(eta), f.y(p)]} stroke="ink-3" dashed />
                    <Segment from={[f.left, f.y(p)]} to={[f.x(eta), f.y(p)]} stroke="ink-3" dashed />
                    <Dot x={f.x(eta)} y={f.y(p)} />
                    <PointLabel f={f} x={f.x(eta)} y={f.y(p)} text={`p = ${p.toFixed(3)}`} />
                </svg>
                <Track
                    label="Log-odds"
                    style={{ left: f.left, width: f.right - f.left, top: f.top, height: f.bottom - f.top + 24 }}
                    value={eta}
                    min={ETA.min}
                    max={ETA.max}
                    valueText={`log-odds ${fixed(eta, 1)}, probability ${p.toFixed(3)}`}
                    onDrag={(fraction) => onChange(Math.round((ETA.min + fraction * (ETA.max - ETA.min)) * 10) / 10)}
                    onKey={(key) => onChange(stepValue(eta, key, ETA))}
                    hint="The arrow keys change the log-odds by 0.1. Page Up and Page Down change them by 1."
                />
            </div>
            <Readout
                items={[
                    ['log-odds η', fixed(eta, 1)],
                    ['odds', formatOdds(Math.exp(eta))],
                    ['probability', p.toFixed(4)],
                ]}
            />
        </figure>
    );
}

interface LinePanelsProps {
    line: Line;
    x: number;
    onX: (x: number) => void;
    // The x axis of both charts.
    domain: [number, number];
    // The range of the point, which may stop short of the axis.
    limits: { min: number; max: number; step: number };
    // Also mark x + 1, with the change between the two points on each scale.
    unit?: boolean;
}

const LOG_ODDS_RANGE: [number, number] = [-8, 8];

// One line drawn twice over the same x axis: straight on the log-odds scale
// and S-shaped on the probability scale. A drag on either chart moves x on both.
export function LinePanels(props: LinePanelsProps) {
    return (
        <div className="grid gap-4 md:grid-cols-2">
            <LinePanel {...props} scale="logOdds" />
            <LinePanel {...props} scale="probability" />
        </div>
    );
}

function LinePanel({
    line,
    x,
    onX,
    domain,
    limits,
    unit = false,
    scale,
}: LinePanelsProps & { scale: 'logOdds' | 'probability' }) {
    const [ref, width] = useWidth<HTMLDivElement>(420);
    const height = 290;
    const logOdds = scale === 'logOdds';
    const f = frame(width, height, domain, logOdds ? LOG_ODDS_RANGE : [0, 1]);
    const value = (at: number) => (logOdds ? logOddsAt(line, at) : probabilityAt(line, at));
    const inside = (v: number) => !logOdds || (v >= LOG_ODDS_RANGE[0] && v <= LOG_ODDS_RANGE[1]);
    const text = (v: number) => (logOdds ? fixed(v, 2) : v.toFixed(3));
    const symbol = logOdds ? 'η' : 'p';

    const straight = clipLine(f, [f.x(domain[0]), f.y(value(domain[0]))], [f.x(domain[1]), f.y(value(domain[1]))]);
    const curve = grid(domain[0], domain[1], 61).map((at): [number, number] => [f.x(at), f.y(value(at))]);

    const here = value(x);
    const next = value(x + 1);
    const change = next - here;
    const description = logOdds
        ? `The line is straight on the log-odds scale. At x = ${fixed(x, 1)} the log-odds are ${fixed(here, 2)}.`
        : `The same line is an S-shaped curve on the probability scale. At x = ${fixed(x, 1)} the probability is ${here.toFixed(3)}.`;

    return (
        <figure className="flex min-w-0 flex-col gap-1">
            <figcaption className="font-mono text-[12px] text-ink-2">
                {logOdds ? 'Log-odds scale' : 'Probability scale'}
            </figcaption>
            <div ref={ref} className="relative" style={{ height }}>
                <svg width={width} height={height} className="absolute inset-0" role="img" aria-label={description}>
                    <Axes
                        frame={f}
                        xTicks={[0, 2, 4, 6, 8, 10]}
                        yTicks={logOdds ? [-8, -4, 0, 4, 8] : PROBABILITY_TICKS}
                        xLabel="x"
                        yLabel={logOdds ? 'log-odds η' : 'probability p'}
                        formatY={logOdds ? signed : String}
                        rules={logOdds ? [0] : [0.5, 1]}
                    />
                    {logOdds ? (
                        straight && <Segment from={straight[0]} to={straight[1]} stroke="series-1" width={2.4} />
                    ) : (
                        <Curve points={curve} stroke="series-1" />
                    )}
                    <Segment from={[f.x(x), f.bottom]} to={[f.x(x), f.top]} stroke="ink-3" dashed />
                    {unit && inside(here) && inside(next) && (
                        <>
                            <Segment from={[f.x(x), f.y(here)]} to={[f.x(x + 1), f.y(here)]} stroke="ink" />
                            <Segment from={[f.x(x + 1), f.y(here)]} to={[f.x(x + 1), f.y(next)]} stroke="ink" />
                            <text
                                x={f.x(x + 0.5)}
                                y={f.y(here) + (change >= 0 ? 15 : -7)}
                                textAnchor="middle"
                                className="fill-ink font-mono text-[11px]"
                            >
                                +1
                            </text>
                            <text
                                x={f.x(x + 1) + 6}
                                y={(f.y(here) + f.y(next)) / 2 + 4}
                                className="fill-ink font-mono text-[11px] font-bold"
                            >
                                {change >= 0 ? '+' : '−'}
                                {Math.abs(change).toFixed(logOdds ? 2 : 3)}
                            </text>
                            <Dot x={f.x(x + 1)} y={f.y(next)} color="series-1" size={12} />
                        </>
                    )}
                    {inside(here) && <Dot x={f.x(x)} y={f.y(here)} />}
                    {!unit && (
                        <PointLabel
                            f={f}
                            x={f.x(x)}
                            y={inside(here) ? f.y(here) : f.top + 20}
                            text={`${symbol} = ${text(here)}`}
                        />
                    )}
                </svg>
                <Track
                    label={`x on the ${logOdds ? 'log-odds' : 'probability'} chart`}
                    style={{ left: f.left, width: f.right - f.left, top: f.top, height: f.bottom - f.top + 24 }}
                    value={x}
                    min={limits.min}
                    max={limits.max}
                    valueText={`x ${fixed(x, 1)}, ${logOdds ? 'log-odds' : 'probability'} ${text(here)}`}
                    onDrag={(fraction) => {
                        const at = domain[0] + fraction * (domain[1] - domain[0]);
                        onX(Math.min(limits.max, Math.max(limits.min, Math.round(at * 10) / 10)));
                    }}
                    onKey={(key) => onX(stepValue(x, key, limits))}
                    hint="The arrow keys change x by 0.1. Page Up and Page Down change it by 1."
                />
            </div>
        </figure>
    );
}

interface LatentFigureProps {
    eta: number;
    onChange: (eta: number) => void;
    noise: Noise;
    // Needed for the normal distribution. The logistic curves draw without it.
    stats: Stats | undefined;
}

const LATENT_RANGE: [number, number] = [-10, 10];
const UPPER = 210;
const LOWER = 200;

// The latent variable's density centered at η, with the area above 0 shaded,
// over a chart that plots that area against η.
export function LatentFigure({ eta, onChange, noise, stats }: LatentFigureProps) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const top = frame(width, UPPER, LATENT_RANGE, [0, 0.44]);
    // Drawn in a group shifted down by the upper chart's height.
    const lower = frame(width, LOWER, LATENT_RANGE, [0, 1]);
    const height = UPPER + LOWER;
    const normal = noise === 'normal' && stats;

    const xs = useMemo(() => grid(LATENT_RANGE[0], LATENT_RANGE[1], 161), []);
    const density = useMemo(
        () =>
            normal
                ? Array.from(stats.pdf_grid(DistKind.Normal, new Float64Array([eta, 1]), new Float64Array(xs)))
                : xs.map((x) => logisticDensity(x - eta)),
        [normal, stats, eta, xs],
    );
    const cdf = useMemo(
        () => (normal ? Array.from(stats.normal_cdf_grid(new Float64Array(xs))) : xs.map(logistic)),
        [normal, stats, xs],
    );
    const area = normal ? stats.normal_cdf_grid(new Float64Array([eta]))[0] : logistic(eta);

    const outline = xs.map((x, i): [number, number] => [top.x(x), top.y(density[i])]);
    const shaded = outline.filter((_, i) => xs[i] >= 0);
    const zero = top.x(0);
    const name = normal ? 'normal' : 'logistic';

    return (
        <figure className="flex flex-col gap-3">
            <div ref={ref} className="relative" style={{ height }}>
                <svg
                    width={width}
                    height={height}
                    className="absolute inset-0"
                    role="img"
                    aria-label={`The ${name} density of the latent variable is centered at ${fixed(eta, 1)}. The area above 0 is ${area.toFixed(3)}. A second chart plots that area against the center.`}
                >
                    <path
                        d={`M${zero},${top.bottom}L${shaded.map(([px, py]) => `${px},${py}`).join('L')}L${top.right},${top.bottom}Z`}
                        className="fill-series-2 opacity-35"
                    />
                    <Axes
                        frame={top}
                        xTicks={[-10, -5, 0, 5, 10]}
                        yTicks={[0, 0.2, 0.4]}
                        xLabel="latent variable Y*"
                        yLabel="density"
                        formatX={signed}
                    />
                    <Curve points={outline} stroke="series-1" />
                    <Segment from={[zero, top.top]} to={[zero, top.bottom]} stroke="ink" dashed />
                    <text x={zero + 6} y={top.top + 11} className="fill-ink font-mono text-[11px]">
                        Y = 1 above 0
                    </text>
                    <text
                        x={top.right}
                        y={top.top + 30}
                        textAnchor="end"
                        className="fill-series-2 font-mono text-[12px] font-bold"
                    >
                        shaded area = {area.toFixed(3)}
                    </text>
                    <Dot x={top.x(eta)} y={top.bottom} />
                    <text
                        x={Math.min(top.right - 34, Math.max(top.left + 34, top.x(eta)))}
                        y={top.bottom - 12}
                        textAnchor="middle"
                        className="fill-ink font-mono text-[12px] font-bold"
                    >
                        η = {fixed(eta, 1)}
                    </text>

                    <g transform={`translate(0 ${UPPER})`}>
                        <Axes
                            frame={lower}
                            xTicks={[-10, -5, 0, 5, 10]}
                            yTicks={[0, 0.5, 1]}
                            xLabel="linear predictor η"
                            yLabel="P(Y = 1)"
                            formatX={signed}
                            rules={[0.5, 1]}
                        />
                        <Curve
                            points={xs.map((x, i): [number, number] => [lower.x(x), lower.y(cdf[i])])}
                            stroke="series-2"
                        />
                        <Segment
                            from={[lower.x(eta), lower.bottom]}
                            to={[lower.x(eta), lower.y(area)]}
                            stroke="ink-3"
                            dashed
                        />
                        <Dot x={lower.x(eta)} y={lower.y(area)} />
                    </g>
                </svg>
                <Track
                    label="Linear predictor η"
                    style={{ left: top.left, width: top.right - top.left, top: top.top, height: height - top.top - 20 }}
                    value={eta}
                    min={ETA.min}
                    max={ETA.max}
                    valueText={`η ${fixed(eta, 1)}, probability ${area.toFixed(3)}`}
                    onDrag={(fraction) => {
                        const at = LATENT_RANGE[0] + fraction * (LATENT_RANGE[1] - LATENT_RANGE[0]);
                        onChange(Math.min(ETA.max, Math.max(ETA.min, Math.round(at * 10) / 10)));
                    }}
                    onKey={(key) => onChange(stepValue(eta, key, ETA))}
                    hint="The arrow keys change η by 0.1. Page Up and Page Down change it by 1."
                />
            </div>
            <Readout
                items={[
                    ['noise', name],
                    ['η', fixed(eta, 1)],
                    ['P(Y = 1)', area.toFixed(4)],
                ]}
            />
        </figure>
    );
}

interface ProbitFigureProps {
    scale: number;
    stats: Stats | undefined;
}

const PROBIT_RANGE: [number, number] = [-6, 6];

// The logistic function against the normal distribution function with its
// argument divided by `scale`, over a chart of the difference between them.
export function ProbitFigure({ scale, stats }: ProbitFigureProps) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const upperHeight = 270;
    const lowerHeight = 170;
    const upper = frame(width, upperHeight, PROBIT_RANGE, [0, 1]);
    const lower = frame(width, lowerHeight, PROBIT_RANGE, [-0.13, 0.13]);

    const etas = useMemo(() => grid(PROBIT_RANGE[0], PROBIT_RANGE[1], 121), []);
    const logisticCurve = etas.map(logistic);
    const normalCurve = useMemo(
        () => stats && Array.from(stats.normal_cdf_grid(Float64Array.from(etas, (eta) => eta / scale))),
        [stats, etas, scale],
    );
    const gap = useMemo(() => stats?.logistic_normal_gap(scale), [stats, scale]);

    return (
        <figure className="flex flex-col gap-3">
            <div ref={ref} className="flex min-w-0 flex-col gap-1 overflow-hidden">
                <p className="flex flex-wrap gap-x-4 font-mono text-[12px] text-ink-2">
                    <span>
                        <Swatch color="bg-series-1" /> logistic function
                    </span>
                    <span>
                        <Swatch color="bg-series-2" /> Φ(η / {scale.toFixed(3)})
                    </span>
                </p>
                <svg
                    width={width}
                    height={upperHeight}
                    className="max-w-full"
                    role="img"
                    aria-label={`The logistic function and the normal distribution function of η divided by ${scale.toFixed(3)}.${gap === undefined ? '' : ` They differ by at most ${gap.toFixed(4)}.`}`}
                >
                    <Axes
                        frame={upper}
                        xTicks={[-6, -4, -2, 0, 2, 4, 6]}
                        yTicks={PROBABILITY_TICKS}
                        xLabel="η"
                        yLabel="probability"
                        formatX={signed}
                        rules={[0.5, 1]}
                    />
                    <Curve
                        points={etas.map((eta, i): [number, number] => [upper.x(eta), upper.y(logisticCurve[i])])}
                        stroke="series-1"
                    />
                    {normalCurve && (
                        <Curve
                            points={etas.map((eta, i): [number, number] => [upper.x(eta), upper.y(normalCurve[i])])}
                            stroke="series-2"
                        />
                    )}
                </svg>
                <p className="font-mono text-[12px] text-ink-2">
                    Φ(η / {scale.toFixed(3)}) minus the logistic function
                </p>
                <svg width={width} height={lowerHeight} className="max-w-full" aria-hidden="true">
                    <Axes
                        frame={lower}
                        xTicks={[-6, -4, -2, 0, 2, 4, 6]}
                        yTicks={[-0.1, 0, 0.1]}
                        xLabel="η"
                        yLabel="difference"
                        formatX={signed}
                        formatY={(value) => fixed(value, 1)}
                        rules={[0]}
                    />
                    {normalCurve && (
                        <Curve
                            points={etas.map((eta, i): [number, number] => [
                                lower.x(eta),
                                lower.y(normalCurve[i] - logisticCurve[i]),
                            ])}
                            stroke="ink"
                        />
                    )}
                </svg>
            </div>
            <Readout
                items={[
                    ['scale s', scale.toFixed(3)],
                    ['largest difference', gap === undefined ? '…' : gap.toFixed(4)],
                ]}
            />
        </figure>
    );
}

export function Swatch({ color }: { color: string }) {
    return <span className={`mr-1 inline-block h-[3px] w-5 rounded-full align-middle ${color}`} aria-hidden="true" />;
}
