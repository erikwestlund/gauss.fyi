---
name: writing
description: Reviews gauss.fyi's reader-facing text with Gemini 4 Neon against Erik's writing rules and this project's style, then applies the edits that hold up. Use after a substantial batch of writing (a new page or walkthrough, several components' copy, a docs rewrite), not after every small edit.
---

# Writing review with Gemini

A second model reads the site's text against Erik's writing rules and proposes edits. The agent that wrote the text reviews every proposal and applies only the ones that keep the meaning and facts intact.

## When to run

- After a substantial batch of writing: a new concept page or walkthrough, a pass over several components' copy, or a rewrite of `docs/`.
- Before merging a branch that changed a lot of reader-facing text.
- Not after each step or small edit. A review costs a minute or two of Gemini time, and its suggestions are most useful on finished text.

## What it reads

Reader-facing text only. That covers JSX text, labels, captions, button text, aria labels, and step copy in `resources/js/`. It also covers concept titles and summaries in `database/migrations/`, and prose in `docs/` when you ask for it. Code, identifiers, class names, and math notation are out of scope.

## Rules it applies

1. Erik's global writing rules in `~/.claude/skills/writing/SKILL.md`. The script reads that file, so the rules stay in one place.
2. This project's rules in `project-rules.md`, next to this file.

## Steps

1. List the files whose text changed since the last review, for example `git diff --name-only main -- resources/js database/migrations`.
2. Run the review. It prints JSON with one entry per proposed edit (`file`, `find`, `replace`, `rule`):

   ```sh
   node .agents/skills/writing/scripts/gemini-review.mjs resources/js/lib/examples.ts resources/js/components/concept/MeasurementWalkthrough.tsx > /tmp/writing-review.json
   ```

   It uses `agy` (the Antigravity CLI) with the `gemini-4-neon-high` model. Override the model with `GEMINI_MODEL`. Gemini runs in print mode and only returns text, so it never edits files.

3. Review every proposal before applying it. Apply an edit only if:
   - the facts, numbers, units, and history stay correct (Gemini may "simplify" a date, a quantity, or a claim into something false)
   - it still reads naturally where it appears (a button, a narrow label, a step title)
   - it only changes text, not code
   - `find` occurs exactly once in the file

   Reject the rest. A rejected suggestion with a good point can still prompt your own rewrite.

4. Apply the accepted edits with your editor tools. Then run `npm run types:check` and `npm run check`, and look at the changed pages in the browser.
5. In your report, say how many edits Gemini proposed and how many you applied, and name any you rejected for being wrong.
