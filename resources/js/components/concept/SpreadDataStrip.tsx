import { CritterIcon } from '@/components/viz/Critters';
import { type CritterId, SIZES, SUBJECTS, critterOf } from '@/lib/spread';

import type { SpreadData } from './useSpreadData';

interface Props {
    data: SpreadData;
    // Opens the first step, where the data is made.
    onEdit: () => void;
}

const select =
    'max-sm:hidden rounded-full border-2 border-rule bg-card py-1 pr-7 pl-3 text-sm font-semibold text-ink hover:border-ink-3';

// The data maker, folded into a bar pinned to the top of later steps, so the
// data can change while every figure and calculation below follows it.
export function SpreadDataStrip({ data, onEdit }: Props) {
    const { critter, subject, n } = data;

    return (
        <div
            role="group"
            aria-label="Your data"
            className="sticky top-0 z-10 -mx-1 flex items-center gap-2 rounded-2xl max-lg:top-12 sm:flex-wrap border-2 border-ink bg-card/95 px-3 py-2.5 shadow-[2px_2px_0_var(--color-ink)] backdrop-blur-sm"
        >
            <CritterIcon id={critter.id} size={28} />
            <p className="min-w-0 flex-1 truncate font-mono text-xs text-ink-2 sm:hidden">
                n = {n}, {critter.measure}
            </p>
            <label className="sr-only" htmlFor="strip-subject">
                Subject
            </label>
            <select
                id="strip-subject"
                className={select}
                value={critter.id}
                onChange={(event) => data.choose(critterOf(event.target.value as CritterId, critter.measureId))}
            >
                {SUBJECTS.map((option) => (
                    <option key={option.id} value={option.id}>
                        {option.many[0].toUpperCase() + option.many.slice(1)}
                    </option>
                ))}
            </select>
            <label className="sr-only" htmlFor="strip-unit">
                Unit
            </label>
            <select
                id="strip-unit"
                className={select}
                value={critter.measureId}
                onChange={(event) => data.choose(critterOf(critter.id, event.target.value))}
            >
                {subject.measures.map((option) => (
                    <option key={option.id} value={option.id}>
                        {option.measure} ({option.unit})
                    </option>
                ))}
            </select>
            <label className="sr-only" htmlFor="strip-size">
                How many
            </label>
            <select
                id="strip-size"
                className={`${select} font-mono`}
                value={n}
                onChange={(event) => data.resize(Number(event.target.value))}
            >
                {SIZES.map((size) => (
                    <option key={size} value={size}>
                        n = {size}
                    </option>
                ))}
            </select>
            <div className="ml-auto flex shrink-0 gap-2">
                <button type="button" className="btn btn-sm" onClick={data.drawAtRandom}>
                    <span className="sm:hidden">Redraw</span>
                    <span className="max-sm:hidden">Draw at random</span>
                </button>
                <button type="button" className="btn btn-sm" onClick={onEdit}>
                    Edit data
                </button>
            </div>
        </div>
    );
}
