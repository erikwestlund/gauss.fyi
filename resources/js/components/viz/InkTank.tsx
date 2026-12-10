import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    // Horizontal positions in mm from where the ink started, one per particle.
    positions: number[];
    // Half the tank's width, in mm.
    halfWidth?: number;
}

const HEIGHT = 150;

// A tank of still water with ink particles. Vertical positions are fixed
// scatter, so only the horizontal spread carries meaning.
export function InkTank({ positions, halfWidth = 20 }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const left = 16;
    const right = width - 16;
    const x = (mm: number) => left + ((mm + halfWidth) / (2 * halfWidth)) * (right - left);

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={HEIGHT}
                role="img"
                aria-label={`A tank of water with ${positions.length} ink particles.`}
            >
                <Sketch
                    drawable={sketch.rectangle(left, 10, right - left, HEIGHT - 20, {
                        fill: 'water',
                        fillStyle: 'hachure',
                        hachureGap: 9,
                        roughness: 1.2,
                        strokeWidth: 1.4,
                    })}
                    stroke="ink-3"
                    fill="water"
                />
                {positions.map((mm, i) => (
                    <circle
                        key={i}
                        cx={x(mm)}
                        cy={22 + SCATTER[i % SCATTER.length] * (HEIGHT - 44)}
                        r={2.4}
                        className="fill-series-1"
                    />
                ))}
            </svg>
        </div>
    );
}

const SCATTER = Array.from({ length: 997 }, (_, i) => {
    const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
    return v - Math.floor(v);
});
