#!/usr/bin/env node
// Asks Gemini (through the Antigravity CLI, `agy`) to review reader-facing text
// in the given files against Erik's writing rules and this project's rules.
// Prints JSON: { "edits": [{ "file", "find", "replace", "rule" }] }.
// Gemini only returns text; the calling agent decides which edits to apply.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const files = process.argv.slice(2);
if (files.length === 0) {
    console.error('Usage: gemini-review.mjs <file> [file ...]');
    process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
const globalRules = join(homedir(), '.claude/skills/writing/SKILL.md');
if (!existsSync(globalRules)) {
    console.error(`Erik's writing rules were not found at ${globalRules}.`);
    process.exit(1);
}

const stripFrontmatter = (text) => text.replace(/^---\n[\s\S]*?\n---\n/, '');
const rules = stripFrontmatter(readFileSync(globalRules, 'utf8'));
const projectRules = readFileSync(join(here, '..', 'project-rules.md'), 'utf8');
const sources = files
    .map((file) => `=== FILE: ${relative(process.cwd(), file)} ===\n${readFileSync(file, 'utf8')}`)
    .join('\n\n');

const prompt = `You are a copy editor for gauss.fyi, an interactive site that teaches statistics.

Review only the reader-facing text in the files below: JSX text, labels, captions, button text, aria labels, headings, step copy, and user-visible string literals. Do not change code, identifiers, class names, imports, comments, math notation, or TeX.

Apply these writing rules:

${rules}

${projectRules}

Erik's corrections in the rules above show what he rejects. Read every sentence and every heading on its own, and check each one against this list. Earlier reviews missed these, so treat them as the most important checks:

1. Commas. Remove any comma the sentence reads correctly without. Split two clauses joined by ", and", ", so", or ", while" into two sentences, or join short ones with a bare "and". Keep the Oxford comma in lists of three or more.
2. Third person. Explanations do not address the reader as "you". Imperative instructions for a control ("Click “Play” below") are fine.
3. Staged scenarios. Sentences that open with "Put", "Imagine", "Suppose", or "Picture" and then describe the result get rewritten to describe the result directly.
4. Personified data. Dots, draws, samples, and data do not arrive, land, end up, collect, or show up.
5. Headings say the fact plainly ("Height is partially genetic"). No idioms or indirect phrasings ("Height runs partly in families").
6. Roundabout subjects. Make the thing the subject ("Some variants are linked to height") instead of a locator ("At some of these places").

Propose an edit for every sentence that breaks a rule. Many edits are normal. Propose nothing only for text that passes every check.

Return proposed edits as JSON. For each edit:
- "file": the path exactly as given after "=== FILE:".
- "find": an exact substring of that file, copied character for character, long enough to occur only once.
- "replace": the replacement text.
- "rule": the rule the edit applies, in a few words.

Keep every fact, date, number, unit, and name exactly as written. Keep button and label text short enough for its place. Do not use any tools.

${sources}`;

const schema = {
    type: 'object',
    properties: {
        edits: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    file: { type: 'string' },
                    find: { type: 'string' },
                    replace: { type: 'string' },
                    rule: { type: 'string' },
                },
                required: ['file', 'find', 'replace', 'rule'],
            },
        },
    },
    required: ['edits'],
};

const scratch = mkdtempSync(join(tmpdir(), 'writing-review-'));
const schemaPath = join(scratch, 'schema.json');
writeFileSync(schemaPath, JSON.stringify(schema));

const output = execFileSync(
    'agy',
    [
        '-p',
        prompt,
        '--model',
        process.env.GEMINI_MODEL ?? 'gemini-4-neon-high',
        '--disable-slash-commands',
        '--output-format',
        'json',
        '--json-schema',
        schemaPath,
        '--print-timeout',
        '900s',
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, cwd: scratch },
);

const result = JSON.parse(output);
if (result.status !== 'SUCCESS' || !result.structured_output) {
    console.error(`Gemini review failed: ${result.status ?? 'no status'}`);
    process.exit(1);
}

// Flag edits whose `find` text is missing or ambiguous, so the agent can skip them quickly.
const edits = result.structured_output.edits.map((edit) => {
    const path = files.find((file) => relative(process.cwd(), file) === edit.file) ?? edit.file;
    const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
    const matches = text.split(edit.find).length - 1;
    return matches === 1
        ? edit
        : { ...edit, problem: matches === 0 ? 'find text not in file' : `find text occurs ${matches} times` };
});

console.log(JSON.stringify({ model: process.env.GEMINI_MODEL ?? 'gemini-4-neon-high', edits }, null, 2));
