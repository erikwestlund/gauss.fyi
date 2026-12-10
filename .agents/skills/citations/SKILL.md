---
name: citations
description: Cites, links, and verifies every factual claim on gauss.fyi through the reference registry in resources/js/lib/references.ts. Use whenever writing or editing text that states a fact, number, date, name, finding, or piece of history.
---

# Citations

Three rules, with no exceptions:

1. **Always cite.** Every factual claim a reader could check gets a citation: numbers, dates, names, study findings, and history. Model choices ("this simulation uses 12,000 variants") and arithmetic the page itself shows do not need one.
2. **Always link.** Every reference has a working URL. Use the DOI link (`https://doi.org/…`) when the work has a DOI. Otherwise use a stable publisher, archive, or institutional page.
3. **Always verify.** Before a claim ships:
   - Run `npm run refs:check` and confirm it passes. It confirms each DOI resolves and that Crossref's title matches, and that every other URL loads and contains the expected text. It also checks that every cited id exists.
   - Read the source and confirm it supports the exact claim as worded, including the number, the year, and the population. A resolving link is not enough: a wrong DOI can resolve to a different paper. Record what the source supports, with a section, page, or "abstract", in the entry's `supports` list.

Never cite from memory without checking. If a claim cannot be verified, soften it to what the source does say, or remove it.

## Adding a source

1. Find the work. For a DOI, confirm it with Crossref: `https://api.crossref.org/works/<doi>` returns the title, journal, year, volume, and pages. Copy them from there, not from memory.
2. Read enough of it to confirm the claim. The abstract (from Europe PMC, PubMed, or the publisher) is often enough for a headline number.
3. Add an entry to `resources/js/lib/references.ts`:
   - `authors` as cited ("Yengo et al." or "Hald")
   - `year`, `title`, `venue` (with volume and pages), and `url`
   - `doi` when there is one
   - `verify`: a `title` fragment that Crossref must contain, or a `text` fragment that the page must contain. When the page renders in JavaScript (a data.census.gov table), add `at`: the URL of the data file behind it, where the `text` is checked. Use a row of the data itself as the `text`.
   - `supports`: the specific claims the source backs
4. Run `npm run refs:check`.

## Citing on a page

- Inline: `<Cite id="yengo2022" />` after the claim renders a short author-year link. The id is typed, so a missing entry fails `npm run types:check`.
- Per walkthrough step: list the step's sources in `sources: ['yengo2022', 'silventoinen2003']`. The step shows them under its text with full details and links.
- Match the claim to the source's own scope. If a study covers women in eight countries, do not state it as true of everyone.

## Before committing

Run `npm run refs:check`. Pages, prose, and docs should not ship with an unverified or failing reference.
