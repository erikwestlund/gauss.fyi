import type { LogisticView } from '@/components/concept/useInteractionModel';
import { AGE_GROUPS, AGE_MAX, AGE_MIN, LOGISTIC_CENTER, show } from '@/lib/interaction';

import { Axes, Dashed, type Frame, Gap, PlotLabel, plotFrame } from './plot';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    view: LogisticView | undefined;
    // γ₀, γ₁, γ₂, γ₃ on the log-odds scale, with age centered.
    gamma: [number, number, number, number];
    age: number;
    description: string;
}

const MARGIN = { top: 30, right: 14, bottom: 44, left: 40 };
const HEIGHT = 320;
const LOG_ODDS: [number, number] = [-5, 3];
const SEXES = [
    { name: 'men', color: 'series-1', text: 'fill-series-1' },
    { name: 'women', color: 'series-2', text: 'fill-series-2' },
] as const;

// Where the lines are named: young ages, where they are furthest apart with the starting coefficients.
const LABEL_AGE = AGE_MIN + 6;
const LABEL_INDEX = 2 * (LABEL_AGE - AGE_MIN);

const logit = (p: number) => Math.log(p / (1 - p));

// The same logistic model on two scales: straight lines in log-odds on the
// left, and the probabilities they imply on the right.
export function ScalePanels({ view, gamma, age, description }: Props) {
    const [g0, g1, g2, g3] = gamma;
    const logOdds = (woman: number, at: number) => g0 + g1 * woman + (g2 + g3 * woman) * (at - LOGISTIC_CENTER);

    return (
        <figure className="grid gap-4 sm:grid-cols-2" role="img" aria-label={description}>
            <Panel title="Log-odds scale" yDomain={LOG_ODDS} yLabel="log-odds">
                {(frame) => (
                    <>
                        {SEXES.map(({ name, color, text }, woman) => (
                            <g key={name}>
                                <Sketch
                                    drawable={sketch.line(
                                        frame.x(AGE_MIN),
                                        clamp(frame, logOdds(woman, AGE_MIN)),
                                        frame.x(AGE_MAX),
                                        clamp(frame, logOdds(woman, AGE_MAX)),
                                        { strokeWidth: 2.6, roughness: 0.8 },
                                    )}
                                    stroke={color}
                                />
                                <Observed frame={frame} woman={woman} color={color} value={logit} />
                                <LineLabel
                                    frame={frame}
                                    y={logOdds(woman, LABEL_AGE)}
                                    above={logOdds(woman, LABEL_AGE) >= logOdds(1 - woman, LABEL_AGE)}
                                    tone={text}
                                >
                                    {name}
                                </LineLabel>
                            </g>
                        ))}
                        <Marker
                            frame={frame}
                            age={age}
                            men={logOdds(0, age)}
                            women={logOdds(1, age)}
                            label={show(logOdds(1, age) - logOdds(0, age), 2)}
                        />
                    </>
                )}
            </Panel>
            <Panel
                title="Probability scale"
                yDomain={[0, 1]}
                yLabel="probability"
                formatY={(value) => `${Math.round(100 * value)}%`}
            >
                {(frame) => (
                    <>
                        {view &&
                            SEXES.map(({ name, color, text }, woman) => {
                                const curve = view[name];
                                const points = view.ages
                                    .map((at, i) => [frame.x(at), frame.y(curve[i])] as [number, number])
                                    .filter((_, i) => i % 10 === 0 || i === curve.length - 1);

                                return (
                                    <g key={name}>
                                        <Sketch
                                            drawable={sketch.curve(points, { strokeWidth: 2.6, roughness: 0.35 })}
                                            stroke={color}
                                        />
                                        <Observed frame={frame} woman={woman} color={color} value={(p) => p} />
                                        <LineLabel
                                            frame={frame}
                                            y={curve[LABEL_INDEX]}
                                            above={
                                                curve[LABEL_INDEX] >= view[woman === 0 ? 'women' : 'men'][LABEL_INDEX]
                                            }
                                            tone={text}
                                        >
                                            {name}
                                        </LineLabel>
                                    </g>
                                );
                            })}
                        {view && (
                            <Marker
                                frame={frame}
                                age={age}
                                men={view.at.men}
                                women={view.at.women}
                                label={`${show(100 * view.at.difference)} points`}
                            />
                        )}
                    </>
                )}
            </Panel>
        </figure>
    );
}

const clamp = (frame: Frame, value: number) => Math.min(frame.bottom, Math.max(frame.top, frame.y(value)));

interface PanelProps {
    title: string;
    yDomain: [number, number];
    yLabel: string;
    formatY?: (value: number) => string;
    children: (frame: Frame) => React.ReactNode;
}

function Panel({ title, yDomain, yLabel, formatY, children }: PanelProps) {
    const [ref, width] = useWidth<HTMLDivElement>(320);
    const frame = plotFrame({ width, height: HEIGHT, margin: MARGIN, x: [AGE_MIN, AGE_MAX + 1], y: yDomain });

    return (
        <div className="flex min-w-0 flex-col gap-1" aria-hidden="true">
            <p className="font-mono text-[12px] font-semibold text-ink">{title}</p>
            <div ref={ref} style={{ height: HEIGHT }}>
                <svg width={width} height={HEIGHT}>
                    <Axes frame={frame} xLabel="age in years (Z)" yLabel={yLabel} formatY={formatY} />
                    {children(frame)}
                </svg>
            </div>
        </div>
    );
}

interface ObservedProps {
    frame: Frame;
    woman: number;
    color: string;
    value: (share: number) => number;
}

// The participants' proportion with high pressure in each ten-year age group.
function Observed({ frame, woman, color, value }: ObservedProps) {
    return (
        <>
            {AGE_GROUPS.map((group) => (
                <Sketch
                    key={group.from}
                    drawable={sketch.circle(
                        frame.x((group.from + group.to + 1) / 2),
                        clamp(frame, value(group.share[woman])),
                        8,
                        { fill: 'fill', fillStyle: 'solid', strokeWidth: 1, roughness: 0.5 },
                    )}
                    fill={color}
                />
            ))}
        </>
    );
}

interface LineLabelProps {
    frame: Frame;
    y: number;
    above: boolean;
    tone: string;
    children: string;
}

function LineLabel({ frame, y, above, tone, children }: LineLabelProps) {
    return (
        <PlotLabel
            x={frame.x(LABEL_AGE)}
            y={above ? clamp(frame, y) - 12 : Math.min(clamp(frame, y) + 20, frame.bottom - 8)}
            anchor="middle"
            tone={tone}
        >
            {children}
        </PlotLabel>
    );
}

interface MarkerProps {
    frame: Frame;
    age: number;
    men: number;
    women: number;
    label: string;
}

// The marked age, with the difference between women and men on this panel's scale.
function Marker({ frame, age, men, women, label }: MarkerProps) {
    const px = frame.x(age);

    return (
        <g>
            <Dashed x1={px} y1={frame.top} x2={px} y2={frame.bottom} />
            <PlotLabel x={px} y={frame.top - 8} anchor="middle" tone="fill-ink-2">
                age {age}
            </PlotLabel>
            <Gap
                x={px}
                y1={clamp(frame, men)}
                y2={clamp(frame, women)}
                label={label}
                side={px > (frame.left + frame.right) / 2 ? 'left' : 'right'}
            />
        </g>
    );
}
