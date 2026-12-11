// Moves chart labels apart so none overlaps another. Labels are placed in
// order: the first ones stay where they were asked to go, and each later one
// steps up or down, a little further each time, until it clears every label
// placed before it.

export type Anchor = 'start' | 'middle' | 'end';

export interface Placed {
    x: number;
    y: number;
    anchor: Anchor;
    // The label's text, used to estimate its width.
    text: string;
}

// The width of one character of 11px monospace text, and the label's height.
const CHAR = 6.7;
const HEIGHT = 13;

function box(label: Placed) {
    const width = label.text.length * CHAR;
    const left = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - width : label.x - width / 2;

    return { left, right: left + width, top: label.y - HEIGHT + 3, bottom: label.y + 3 };
}

const overlaps = (a: Placed, b: Placed) => {
    const p = box(a);
    const q = box(b);

    return p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
};

export function dodge<T extends Placed>(labels: T[], limits?: { top: number; bottom: number }): T[] {
    const placed: T[] = [];
    for (const label of labels) {
        let moved = label;
        for (let shift = 1; shift <= 12 && placed.some((other) => overlaps(moved, other)); shift++) {
            // Try above, then below, each step a little further than the last.
            const offset = Math.ceil(shift / 2) * (HEIGHT - 2) * (shift % 2 === 1 ? -1 : 1);
            const y = label.y + offset;
            if (limits && (y > limits.bottom || y - HEIGHT < limits.top)) continue;
            moved = { ...label, y };
        }
        placed.push(moved);
    }

    return placed;
}
