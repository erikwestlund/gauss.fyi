import { useMemo } from 'react';

import { GROUP_COLOR } from './BayesGrid';
import { Sketch, sketch } from './rough';

interface Props {
    // The librarians' share of the bar, from 0 to 1.
    share: number;
    description: string;
}

const WIDTH = 600;
const HEIGHT = 34;
const PAD = 3;

// A hand-drawn bar split between librarians on the left and farmers on the right.
export function ShareBar({ share, description }: Props) {
    const split = PAD + share * (WIDTH - 2 * PAD);
    const [librarians, farmers] = useMemo(() => {
        const options = {
            fill: 'hachure',
            fillStyle: 'hachure',
            hachureGap: 5,
            roughness: 0.8,
            strokeWidth: 1.6,
            seed: 9,
        };

        return [
            sketch.rectangle(PAD, PAD, split - PAD, HEIGHT - 2 * PAD, { ...options, hachureAngle: -41 }),
            sketch.rectangle(split, PAD, WIDTH - PAD - split, HEIGHT - 2 * PAD, { ...options, hachureAngle: 41 }),
        ];
    }, [split]);

    return (
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" role="img" aria-label={description}>
            <Sketch drawable={librarians} stroke={GROUP_COLOR.librarians} fill={GROUP_COLOR.librarians} />
            <Sketch drawable={farmers} stroke={GROUP_COLOR.farmers} fill={GROUP_COLOR.farmers} />
        </svg>
    );
}
