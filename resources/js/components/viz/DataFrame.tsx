import { type ReactNode, useState } from 'react';

export interface Column<Row> {
    // The column's name, in data-frame style, such as "height_cm".
    name: string;
    value: (row: Row, index: number) => ReactNode;
    // Numbers line up on the right; IDs and labels on the left.
    align?: 'left' | 'right';
    // Draws the column in a lighter ink, as for row IDs.
    muted?: boolean;
}

interface Props<Row> {
    columns: Column<Row>[];
    rows: Row[];
    // What the table holds, for screen readers.
    caption: string;
    // Rows per page to offer. "All" is always offered too.
    pageSizes?: number[];
}

const ALL = 0;

// A table printed like a data frame: monospace, column names in data style,
// one row per observation. Long tables split into pages, with a choice of how
// many rows to show at once.
export function DataFrame<Row>({ columns, rows, caption, pageSizes = [10, 25, 50] }: Props<Row>) {
    const [pageSize, setPageSize] = useState(pageSizes[0]);
    const [page, setPage] = useState(0);

    const size = pageSize === ALL ? rows.length : pageSize;
    const pages = Math.max(1, Math.ceil(rows.length / Math.max(1, size)));
    const current = Math.min(page, pages - 1);
    const first = current * size;
    const shown = rows.slice(first, first + size);
    const paged = rows.length > pageSizes[0];
    const sizes = [...pageSizes.filter((option) => option < rows.length), ALL];

    const cell = (column: Column<Row>) =>
        `px-4 py-1 ${column.align === 'right' ? 'text-right' : 'text-left'} ${column.muted ? 'text-ink-2' : ''}`;
    const small = 'rounded-full border-2 px-2.5 py-0.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40';

    return (
        <div className="flex w-fit max-w-full flex-col overflow-hidden rounded-xl border-2 border-ink bg-card shadow-[2px_2px_0_var(--color-ink)]">
            <div className="overflow-x-auto">
                <table className="w-full font-mono text-xs text-ink tabular-nums">
                    <caption className="sr-only">
                        {caption}
                        {paged && pageSize !== ALL && `, rows ${first + 1} to ${first + shown.length}`}
                    </caption>
                    <thead className="bg-paper-2">
                        <tr>
                            {columns.map((column) => (
                                <th
                                    key={column.name}
                                    scope="col"
                                    className={`px-4 py-1.5 font-semibold ${column.align === 'right' ? 'text-right' : 'text-left'}`}
                                >
                                    {column.name}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((row, i) => (
                            <tr key={first + i} className="border-t border-rule">
                                {columns.map((column) => (
                                    <td key={column.name} className={cell(column)}>
                                        {column.value(row, first + i)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {paged && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t-2 border-ink bg-paper-2 px-3 py-2 font-mono text-xs text-ink-2">
                    <div className="flex items-center gap-1.5" role="group" aria-label="Rows per page">
                        <span className="pr-1">rows</span>
                        {sizes.map((option) => (
                            <button
                                key={option}
                                type="button"
                                aria-pressed={option === pageSize}
                                onClick={() => {
                                    setPageSize(option);
                                    setPage(0);
                                }}
                                className={`${small} ${option === pageSize ? 'border-ink bg-ink text-card' : 'border-rule bg-card hover:border-ink-3'}`}
                            >
                                {option === ALL ? 'all' : option}
                            </button>
                        ))}
                    </div>
                    {pages > 1 && (
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                className={`${small} border-ink bg-card text-ink`}
                                onClick={() => setPage(current - 1)}
                                disabled={current === 0}
                                aria-label="Previous page"
                            >
                                ‹
                            </button>
                            <span aria-live="polite" className="min-w-[9ch] text-center tabular-nums">
                                {first + 1}–{first + shown.length} of {rows.length}
                            </span>
                            <button
                                type="button"
                                className={`${small} border-ink bg-card text-ink`}
                                onClick={() => setPage(current + 1)}
                                disabled={current === pages - 1}
                                aria-label="Next page"
                            >
                                ›
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
