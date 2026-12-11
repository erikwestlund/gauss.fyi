import { Link } from '@inertiajs/react';
import { Fragment, type ReactNode } from 'react';

import { Cite } from '@/components/cite/Cite';
import { Tex } from '@/components/math/Tex';
import { REFERENCES, type ReferenceId } from '@/lib/references';

export type ProseSlots = Record<string, ReactNode>;

interface InlineProps {
    text: string;
    slots?: ProseSlots;
    // When true (used in the editor preview), unresolved {{slot}} tokens render as styled badges.
    previewSlots?: boolean;
}

interface ProseProps extends InlineProps {
    className?: string;
}

const isReferenceId = (key: string): key is ReferenceId => Object.prototype.hasOwnProperty.call(REFERENCES, key);

// Matches inline tokens in priority order:
// 1. {{slot}}   2. [@cite]   3. $math$   4. [text](href)
// 5. **bold**   6. *italic*  7. `code`
const INLINE_TOKEN =
    /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}|\[@([A-Za-z0-9_.-]+)\]|\$([^$\n]+?)\$|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`/g;

// Extracts valid citation IDs referenced via `[@id]` in a Markdown string, preserving first-seen order.
export function extractReferenceIds(text: string): ReferenceId[] {
    const seen = new Set<ReferenceId>();
    const ids: ReferenceId[] = [];
    const pattern = /\[@([A-Za-z0-9_.-]+)\]/g;

    for (const match of text.matchAll(pattern)) {
        const key = match[1];
        if (isReferenceId(key) && !seen.has(key)) {
            seen.add(key);
            ids.push(key);
        }
    }

    return ids;
}

// Renders a single inline Markdown string with KaTeX math, citations, links, emphasis, and live {{slots}}.
export function InlineProse({ text, slots, previewSlots = false }: InlineProps) {
    const nodes: ReactNode[] = [];
    let cursor = 0;
    let key = 0;

    for (const match of text.matchAll(INLINE_TOKEN)) {
        const index = match.index ?? 0;
        if (index > cursor) {
            nodes.push(text.slice(cursor, index));
        }

        const [full, slotName, citeId, math, linkText, linkHref, bold, italic, code] = match;

        if (slotName !== undefined) {
            if (slots && Object.prototype.hasOwnProperty.call(slots, slotName)) {
                nodes.push(<Fragment key={key++}>{slots[slotName]}</Fragment>);
            } else if (previewSlots) {
                nodes.push(
                    <span
                        key={key++}
                        className="mx-0.5 inline-block rounded-md border border-dashed border-series-1/60 bg-series-1/10 px-1.5 py-0.5 font-mono text-[0.82em] text-series-1"
                    >
                        {`{{${slotName}}}`}
                    </span>,
                );
            } else {
                nodes.push(full);
            }
        } else if (citeId !== undefined) {
            if (isReferenceId(citeId)) {
                nodes.push(<Cite key={key++} id={citeId} />);
            } else {
                nodes.push(
                    <span key={key++} className="rounded bg-series-3/15 px-1 font-mono text-xs text-series-3">
                        {`[@${citeId}]`}
                    </span>,
                );
            }
        } else if (math !== undefined) {
            nodes.push(<Tex key={key++}>{math}</Tex>);
        } else if (linkText !== undefined && linkHref !== undefined) {
            if (linkHref.startsWith('/')) {
                nodes.push(
                    <Link
                        key={key++}
                        href={linkHref}
                        className="underline decoration-rule underline-offset-4 hover:decoration-ink"
                    >
                        <InlineProse text={linkText} slots={slots} previewSlots={previewSlots} />
                    </Link>,
                );
            } else if (/^https?:\/\//i.test(linkHref)) {
                nodes.push(
                    <a
                        key={key++}
                        href={linkHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline decoration-rule underline-offset-4 hover:decoration-ink"
                    >
                        <InlineProse text={linkText} slots={slots} previewSlots={previewSlots} />
                    </a>,
                );
            } else if (linkHref.startsWith('mailto:')) {
                nodes.push(
                    <a
                        key={key++}
                        href={linkHref}
                        className="underline decoration-rule underline-offset-4 hover:decoration-ink"
                    >
                        <InlineProse text={linkText} slots={slots} previewSlots={previewSlots} />
                    </a>,
                );
            } else {
                nodes.push(full);
            }
        } else if (bold !== undefined) {
            nodes.push(
                <strong key={key++} className="font-semibold text-ink">
                    <InlineProse text={bold} slots={slots} previewSlots={previewSlots} />
                </strong>,
            );
        } else if (italic !== undefined) {
            nodes.push(
                <em key={key++}>
                    <InlineProse text={italic} slots={slots} previewSlots={previewSlots} />
                </em>,
            );
        } else if (code !== undefined) {
            nodes.push(
                <code key={key++} className="rounded bg-paper-2 px-1 py-0.5 font-mono text-[0.88em] text-ink">
                    {code}
                </code>,
            );
        }

        cursor = index + full.length;
    }

    if (cursor < text.length) {
        nodes.push(text.slice(cursor));
    }

    return <>{nodes}</>;
}

const STANDALONE_SLOT = /^\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}$/;
const DISPLAY_MATH = /^\$\$([\s\S]+?)\$\$$/;

// Renders multi-paragraph Markdown stored in the CMS database, hydrating live {{slots}},
// inline/display KaTeX math, and [@citation] references. A paragraph whose every line
// starts with "- " is a bulleted list.
export function Prose({ text, slots, previewSlots = false, className }: ProseProps) {
    const blocks = text
        .replace(/\r\n/g, '\n')
        .split(/\n{2,}/)
        .map((chunk) => chunk.trim())
        .filter((chunk) => chunk.length > 0);

    const rendered = blocks.map((block, index) => {
        const displayMatch = block.match(DISPLAY_MATH);
        if (displayMatch) {
            return (
                <Tex key={index} display className="text-[17px] text-ink">
                    {displayMatch[1].trim()}
                </Tex>
            );
        }

        const slotMatch = block.match(STANDALONE_SLOT);
        if (slotMatch) {
            const slotName = slotMatch[1];
            if (slots && Object.prototype.hasOwnProperty.call(slots, slotName)) {
                const value = slots[slotName];
                return value ? <Fragment key={index}>{value}</Fragment> : null;
            }
            if (previewSlots) {
                return (
                    <div
                        key={index}
                        className="rounded-xl border border-dashed border-series-1/50 bg-series-1/5 px-3 py-2 font-mono text-xs text-series-1"
                    >
                        Live block slot: {`{{${slotName}}}`}
                    </div>
                );
            }
            return null;
        }

        const lines = block.split('\n');
        if (lines.every((line) => /^[-*] /.test(line))) {
            return (
                <ul key={index} className="flex list-disc flex-col gap-2 pl-5">
                    {lines.map((line, item) => (
                        <li key={item}>
                            <InlineProse text={line.slice(2)} slots={slots} previewSlots={previewSlots} />
                        </li>
                    ))}
                </ul>
            );
        }

        return (
            <p key={index}>
                <InlineProse text={block} slots={slots} previewSlots={previewSlots} />
            </p>
        );
    });

    return className ? <div className={className}>{rendered}</div> : <>{rendered}</>;
}
