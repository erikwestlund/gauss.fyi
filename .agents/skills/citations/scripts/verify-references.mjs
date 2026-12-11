#!/usr/bin/env node
// Verifies every entry in resources/js/lib/references.ts:
//   - a DOI must resolve at doi.org, and Crossref's title for it must contain verify.title
//   - a doi.org link without a `doi` field must resolve at doi.org
//   - any other URL must load (HTTP 200) and its text must contain verify.text
//   - with verify.at, the URL must load and verify.text is checked at verify.at instead
//     (for a table page that renders in JavaScript, verify.at is the data file behind it)
// It also checks that every id cited in resources/js exists, and lists unused entries.
// Run with: npm run refs:check
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../../..');
const { REFERENCES } = await import(join(root, 'resources/js/lib/references.ts'));
const AGENT = 'gauss-fyi-reference-check/1.0 (+https://gauss.fyi)';

const normalize = (text) =>
    text
        .replace(/<[^>]+>/g, ' ')
        .replace(/&[a-z#0-9]+;/gi, ' ')
        .replace(/[‘’]/g, "'")
        .replace(/\s+/g, ' ')
        .toLowerCase();

async function fetchText(url) {
    const response = await fetch(url, {
        headers: { 'User-Agent': AGENT },
        redirect: 'follow',
        signal: AbortSignal.timeout(30_000),
    });
    return { status: response.status, text: await response.text() };
}

// Whether a DOI is registered, asked of doi.org's API rather than by following
// the link to a publisher, since many publishers refuse automated requests.
async function doiStatus(doi) {
    const resolved = await fetch(`https://doi.org/api/handles/${doi}`, {
        headers: { 'User-Agent': AGENT },
        signal: AbortSignal.timeout(30_000),
    });
    return resolved.status;
}

async function check(id, ref) {
    const problems = [];
    if (ref.doi) {
        const resolved = await doiStatus(ref.doi);
        if (resolved !== 200) problems.push(`DOI ${ref.doi} does not resolve (HTTP ${resolved})`);

        const { status, text } = await fetchText(`https://api.crossref.org/works/${encodeURIComponent(ref.doi)}`);
        if (status !== 200) problems.push(`Crossref has no record for ${ref.doi} (HTTP ${status})`);
        else {
            const work = JSON.parse(text).message;
            const title = (work.title ?? []).join(' ');
            const year = work.issued?.['date-parts']?.[0]?.[0];
            if (ref.verify.title && !normalize(title).includes(normalize(ref.verify.title)))
                problems.push(`Crossref title "${title}" does not contain "${ref.verify.title}"`);
            if (year && year !== ref.year) problems.push(`Crossref year ${year} differs from ${ref.year}`);
        }
        if (!ref.url.toLowerCase().includes(ref.doi.toLowerCase())) problems.push(`url ${ref.url} is not the DOI link`);
    } else {
        // A DOI link without a `doi` field, such as a reissue's DOI for an older edition.
        const linkedDoi = ref.url.match(/^https:\/\/doi\.org\/(.+)$/)?.[1];
        const page = linkedDoi ? { status: await doiStatus(linkedDoi), text: '' } : await fetchText(ref.url);
        if (page.status !== 200)
            problems.push(
                linkedDoi
                    ? `DOI ${linkedDoi} does not resolve (HTTP ${page.status})`
                    : `${ref.url} returned HTTP ${page.status}`,
            );

        const at = ref.verify.at ?? ref.url;
        const { status, text } = ref.verify.at ? await fetchText(at) : page;
        if (ref.verify.at && status !== 200) problems.push(`${at} returned HTTP ${status}`);
        else if (status === 200 && ref.verify.text && !normalize(text).includes(normalize(ref.verify.text)))
            problems.push(`${at} does not contain "${ref.verify.text}"`);
    }
    if (!ref.verify.title && !ref.verify.text) problems.push('no verify.title or verify.text to check against');
    if (!ref.supports?.length) problems.push('no supported claims listed');

    return problems;
}

// Ids used in the app: <Cite id="…"> and sources: ['…', …].
function citedIds() {
    const ids = new Set();
    const walk = (dir) => {
        for (const name of readdirSync(dir)) {
            const path = join(dir, name);
            if (statSync(path).isDirectory()) {
                if (name !== 'wasm') walk(path);
            } else if (/\.(tsx?|jsx?)$/.test(name) && !path.endsWith('references.ts')) {
                const source = readFileSync(path, 'utf8');
                for (const m of source.matchAll(/<Cite\s+id="([^"]+)"/g)) ids.add(m[1]);
                for (const m of source.matchAll(/sources:\s*\[([^\]]*)\]/g))
                    for (const s of m[1].matchAll(/'([^']+)'/g)) ids.add(s[1]);
            }
        }
    };
    walk(join(root, 'resources/js'));
    return ids;
}

let failed = false;
for (const [id, ref] of Object.entries(REFERENCES)) {
    let problems;
    try {
        problems = await check(id, ref);
    } catch (error) {
        problems = [`could not be checked: ${error.message}`];
    }
    console.log(`${problems.length ? '✗' : '✓'} ${id}  ${ref.authors} (${ref.year})`);
    for (const problem of problems) console.log(`    ${problem}`);
    failed ||= problems.length > 0;
}

const cited = citedIds();
for (const id of cited) {
    if (!(id in REFERENCES)) {
        console.log(`✗ cited id "${id}" is not in references.ts`);
        failed = true;
    }
}
const unused = Object.keys(REFERENCES).filter((id) => !cited.has(id));
if (unused.length) console.log(`  unused entries (fine, but consider removing): ${unused.join(', ')}`);

console.log(failed ? '\nReference check failed.' : `\nAll ${Object.keys(REFERENCES).length} references verified.`);
process.exit(failed ? 1 : 0);
