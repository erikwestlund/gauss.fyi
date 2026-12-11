import {
    type Critter,
    type SpreadState,
    convertValues,
    critterOf,
    evenValues,
    flatShape,
    histogramShape,
    isFlat,
    normalShape,
    randomValues,
    subjectById,
} from '@/lib/spread';

// The standard deviation page's data set and every way to change it, shared
// by the data maker on the first step and the strip pinned over later ones.
export function useSpreadData(state: SpreadState, update: (change: Partial<SpreadState>) => void) {
    const critter = critterOf(state.critter, state.measure);
    const subject = subjectById(state.critter);
    const { shape, values, even } = state;
    const n = values.length;
    const uniform = isFlat(shape) && even;
    const normal = even && sameShape(shape, normalShape());

    // Where random draws come from: the shape last drawn or picked.
    const source = state.source ?? shape;
    const placeThrough = (next: number[]) =>
        update({ shape: next, values: evenValues(critter, next, n), even: true, source: undefined });
    // Drawn or dragged values redraw the shape as their histogram.
    const scatter = (next: number[]) =>
        update({ values: next, even: false, source, shape: histogramShape(critter, next) });

    return {
        critter,
        subject,
        shape,
        values,
        even,
        n,
        uniform,
        normal,
        // Each critter's name, singular or plural to match the data's size.
        name: n === 1 ? critter.one : critter.many,
        choose: (next: Critter) => {
            if (next.id === critter.id && next.measureId === critter.measureId) return;
            update({
                critter: next.id,
                measure: next.measureId,
                values: even ? evenValues(next, shape, n) : convertValues(values, critter, next),
            });
        },
        resize: (size: number) => {
            if (even) return update({ values: evenValues(critter, shape, size) });
            scatter(size > n ? [...values, ...randomValues(critter, source, size - n)] : values.slice(0, size));
        },
        move: (index: number, value: number) => {
            if (value === values[index]) return;
            scatter(values.map((current, i) => (i === index ? value : current)));
        },
        reshape: placeThrough,
        drawAtRandom: () => scatter(randomValues(critter, source, n)),
        spaceEvenly: () => placeThrough(flatShape()),
        normalify: () => placeThrough(normalShape()),
    };
}

export type SpreadData = ReturnType<typeof useSpreadData>;

const sameShape = (a: number[], b: number[]) => a.every((height, bin) => height === b[bin]);
