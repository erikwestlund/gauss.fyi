# gauss.fyi writing rules

These add to Erik's global writing rules.

- **Whimsy is visual, never verbal.** Hand-drawn charts, paper colors, and illustrations carry the personality. The text is plain and matter-of-fact: no jokes, puns, exclamation points, cute names, or playful labels.
- **Write in the first person plural.** The walkthroughs are something we work through together with the reader: "we need some values", "let's make a small data set", "we can see the mean sits in the middle". Use "you" only for what the reader alone does with the controls, and keep "I" out.
- **Critters are for the pictures, not the math.** The cats, lobsters, and people are whimsy in the figures. Explanations, headings, and worked math refer to points, values, or observations: "Point 3", "Select any point to see its deviations", not "Cat 3". Data labels (a `cat_id` column, an axis of critters) can keep the critter's name.
- **Name things plainly.** Seeds are plain numbers. Annotations state facts ("normal curve", "each dot is a sighting", "latest person, 176 cm"). Buttons are short verb phrases ("Add 50", "Take another sighting", "New seed").
- **Explain before showing.** Each walkthrough step states one idea in two or three short sentences, then the figure shows it.
- **Accuracy beats smoothness.** Keep dates, names, numbers, and units exact (Piazzi 1801, Gauss 1809, Hagen 1837, de Moivre 1733; arcseconds written ″). Say when a simulation simplifies the real phenomenon.
- **Every fact is cited, linked, and verified.** Follow the `citations` skill: cite with `<Cite id="…" />` and step `sources`, link to the DOI or a stable page, and run `npm run refs:check`.
- **Don't narrate the figure or the controls.** Prose explains what the reader can't see: the idea, why it matters, what to notice. It never restates what's on screen ("Below are 9 cacti", "the line shows each height") or walks through controls whose headings and labels already say what they do ("Pick what to measure and how many"). Put a usage hint in one short line next to the control it explains.
- **Controls should be self-evident wherever possible.** A control's label and its effect on the figure should explain it. Don't add a hint that restates what a button says. For example, the standard deviation page once had "Draw at random picks new values from your shape. Space evenly starts over with a flat shape." under the buttons Draw at random and Space evenly. The buttons already say it, and pressing one shows it. Add a hint only for a gesture the reader can't see, such as "Press and drag in the box to draw its shape."
- **Buttons that act on a figure go under it,** centered: Draw at random, Sort by size, and the like. Choices that set up the figure (subject, unit, how many) go above it under their headings.
- **Use the right form, not a paragraph.** Several numbers belong in a table, a readout, or a labeled figure. A sequence of operations belongs in displayed math, one line per step. Steps a reader follows belong under headings next to their controls. Write a paragraph only for reasoning.
- **Headings are plain sentences** in sentence case, with no italic or colored words.
- **Aim for the Goldilocks register: not too technical, not plain English.** Write for a curious adult who is learning the field. Use the field's real terms and notation (measures of central tendency, deviation, the point (xᵢ, yᵢ), the centroid (x̄, ȳ)) and gloss each in a few words, as in "the mode (most common value)". Don't fall back to folksy restatements of what the reader can already see. For example, the covariance page once had a step titled "Two numbers per point" that said "Each lobster is one point with two numbers. Its length sets how far across it sits." That is too plain: it explains a scatter plot to someone already looking at one. The better version names the coordinates and the centroid in one sentence and moves on. Equally, don't stack undefined jargon or proofs where an intuition is the point.
- **Use the reader's words.** Introduce a technical term (skewness, arcsecond, allele) once, in plain language, before using it.

## Preferred terms

Use social-science statistical terminology where fields differ:

- **Holding constant** / **held constant**, not *holding fixed* / *held fixed*.
- **Interaction effect** or **interaction term**, not *product term*.
- **Dependent variable** (or **outcome**) and **independent variable** (or **predictor**).
- **Controlling for** or **adjusting for** when adding a variable to a model.

## Questions, titles, and summaries

- **Every page is a question.** The site is organized as questions, not topics: navigation, headings, and breadcrumbs say "Questions", and every page title is a question a reader who doesn't yet know the technical term would ask or search for ("What is a standard deviation?", "Why do normal distributions show up in nature?"). Don't narrow a general idea to one study design or lead with jargon when plain terms name it.
- **Summaries are one short sentence** (about 70–110 characters) that answers the question. They appear on question cards and in search and sharing descriptions, not on the page itself, so the page opens straight into the walkthrough.
