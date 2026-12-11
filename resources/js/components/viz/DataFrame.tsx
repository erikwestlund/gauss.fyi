import { type ReactNode, useState } from 'react';

export interface Column<Row> {
    // The column's name, in data-frame style, such as "height_cm".
    name: string;
    value: (row: Row, index: number) => ReactNode;
    // Numbers line up on the right; IDs and labels on the left.
    align?: 'left' | 'right';
    // Draws the column in a lighter ink, as for row IDs.
    muted?: boolean;
    // Makes the column sortable by this key.
    sortBy?: (row: Row, index: number) => number | string;
}

interface Props<Row> {
    columns: Column<Row>[];
    rows: Row[];
    // What the table holds, for screen readers.
    caption: string;
    // Rows per page to offer. "All" is always offered too.
    pageSizes?: number[];
}

// A column name in the style of a data frame: "length_cm", "speed_cm_per_min".
export const columnName = (...words: string[]) =>
    words
        .join(' ')
        .replace(/\//g, ' per ')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

const ALL = 0;

type Sort = { column: string; direction: 'ascending' | 'descending' } | null;

// A table printed like a data frame: monospace, column names in data style,
// one row per observation. Long tables split into pages, with a choice of how
// many rows to show at once. Sortable columns sort on a click of their name:
// ascending, then descending, then back to the original order.
export function DataFrame<Row>({ columns, rows, caption, pageSizes = [10, 25, 50] }: Props<Row>) {
    const [pageSize, setPageSize] = useState(pageSizes[0]);
    const [page, setPage] = useState(0);
    const [sort, setSort] = useState<Sort>(null);

    // Each row keeps its original index, which IDs and values are computed from.
    const indexed = rows.map((row, index) => ({ row, index }));
    const sorter = sort && columns.find((column) => column.name === sort.column)?.sortBy;
    if (sort && sorter) {
        const sign = sort.direction === 'ascending' ? 1 : -1;
        indexed.sort((a, b) => {
            const x = sorter(a.row, a.index);
            const y = sorter(b.row, b.index);

            return (x < y ? -1 : x > y ? 1 : a.index - b.index) * sign;
        });
    }

    const toggleSort = (name: string) => {
        setPage(0);
        setSort((current) =>
            current?.column !== name
                ? { column: name, direction: 'ascending' }
                : current.direction === 'ascending'
                  ? { column: name, direction: 'descending' }
                  : null,
        );
    };

    const size = pageSize === ALL ? rows.length : pageSize;
    const pages = Math.max(1, Math.ceil(rows.length / Math.max(1, size)));
    const current = Math.min(page, pages - 1);
    const first = current * size;
    const shown = indexed.slice(first, first + size);
    const paged = rows.length > pageSizes[0];
    const sizes = [...pageSizes.filter((option) => option < rows.length), ALL];

    const cell = (column: Column<Row>) =>
        `px-3 py-1.5 sm:px-5 ${column.align === 'right' ? 'text-right' : 'text-left'} ${column.muted ? 'text-ink-2' : ''}`;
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
                                    aria-sort={sort?.column === column.name ? sort.direction : undefined}
                                    className={`px-3 pt-3 pb-2 sm:px-5 font-semibold ${column.align === 'right' ? 'text-right' : 'text-left'}`}
                                >
                                    {column.sortBy ? (
                                        <button
                                            type="button"
                                            onClick={() => toggleSort(column.name)}
                                            className="inline-flex items-center gap-1 rounded hover:text-ink-2"
                                        >
                                            {column.name}
                                            <span aria-hidden="true" className="w-[1ch] text-ink-3">
                                                {sort?.column === column.name
                                                    ? sort.direction === 'ascending'
                                                        ? '↑'
                                                        : '↓'
                                                    : '↕'}
                                            </span>
                                        </button>
                                    ) : (
                                        column.name
                                    )}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="[&>tr:first-child>td]:pt-2.5 [&>tr:last-child>td]:pb-3">
                        {shown.map(({ row, index }) => (
                            <tr key={index} className="border-t border-rule">
                                {columns.map((column) => (
                                    <td key={column.name} className={cell(column)}>
                                        {column.value(row, index)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {paged && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t-2 border-ink bg-paper-2 px-4 py-2.5 font-mono text-xs text-ink-2">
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
