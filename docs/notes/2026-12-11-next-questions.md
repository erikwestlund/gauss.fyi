# Next questions: degrees of freedom, sampling distributions, standard errors

Sketches from 2026-12-11. Built so far: covariance (seven steps) and degrees of
freedom (`/concepts/degrees-of-freedom/free-values`, flagged off in production)
with three steps: Fix the mean, More parameters (a least-squares line that
locks two points), and DF & sampling distribution (2,000 samples, variance by
n and by n − 1). Its text is a placeholder for Erik to rewrite.

## Where things stand

"What is a standard deviation?" (`/concepts/standard-deviation/spread`) has
five steps: Make some data, Find the center, Calculate deviations, Square the
deviations, Standardize. The Standardize step divides by n and says many
sources divide by n − 1 for a sample, with a promise to explain why later. The
questions below keep that promise, in this order:

1. What is a standard deviation? (built)
2. What is covariance?
3. What are degrees of freedom?
4. What is a sampling distribution?
5. What is a standard error?

All of them reuse the lobsters: the data strip, `CritterLine`,
`DeviationChart`, `DataFrame`, `Derivation`, and the shapes from `lib/spread.ts`.

Open from the SD page: its formula is labeled SD but divides by n, while the
last paragraph says a sample SD (n − 1) is "SD". Decide whether the page's
formula is σ, or whether the sentence mentions s.

## What is covariance?

The standard deviation's machinery, extended to two variables. It fits right
after the SD page and before regression, which it sets up.

1. **Two measures per critter.** The same lobsters, each with a length and a
   weight, drawn as a scatter plot. The data maker picks the subject and two
   of its measures, and a control sets how strongly they move together.
2. **Deviations in both directions.** Mark both means, which splits the plot
   into four quadrants. Each lobster has a deviation in length and one in
   weight, drawn as the sides of a rectangle from the point to the two means.
3. **Multiply them.** The product of the two deviations is the rectangle's
   signed area: positive in the upper-right and lower-left quadrants, negative
   in the other two. Shade positive and negative rectangles in two colors, the
   way the deviations page used blue and red.
4. **Average the products.** Their average is the covariance:
   `Cov = (1/n) Σ (xᵢ − x̄)(yᵢ − ȳ)`. Mostly positive rectangles give a positive
   covariance; when they balance it is near zero. Note that a variable's
   covariance with itself is its variance, which ties back to the SD page.
5. **Units, and a lead-in to correlation.** Covariance is in mixed units
   (cm·kg), so its size is hard to read. Dividing by both standard deviations
   gives the correlation, a later question.

The subjects need a second measure each; most already have two (people:
height and weight; lobsters: length and weight; cats: weight and sleep).
Pairs should be generated with a chosen correlation, so the data maker needs a
two-variable version of the shape pad or a correlation control.

## What are degrees of freedom?

Three steps, as Erik proposed: Example, Definition, Application.

### 1. Example: only nine of ten can move

Ten lobsters on a number line with their mean fixed at, say, 1.20 kg. The
reader drags any of the first nine freely. The tenth is locked (drawn
differently, maybe chained or greyed) and moves by itself, because the mean
pins it:

```
x₁₀ = n·x̄ − (x₁ + x₂ + ⋯ + x₉)
    = 10 × 1.20 − (sum of the nine shown live)
```

The algebra updates as the reader drags. The point lands without a definition:
once the mean is known, nine values are free and the tenth is forced.

The same fact in the language of the SD page: deviations sum to zero, so
`d₁₀ = −(d₁ + ⋯ + d₉)`. Show the deviations chart beside the number line with
the tenth bar locked. This ties back to "Deviations sum to 0" and sets up why
the sum of squares has n − 1 degrees of freedom.

A small twist that could make it stick: let the reader pick which lobster is
locked. Any one can be; what matters is that one is.

### 2. Definition: free values minus fitted parameters

Degrees of freedom are the number of values free to vary after we estimate
parameters from the same data: `df = n − (parameters estimated)`.

- A mean: one parameter, n − 1.
- A straight line (intercept and slope): two, n − 2. The regression page can
  link here.
- In general, k parameters: n − k.

Interactive version: a choice of 0, 1, or 2 estimated parameters, and that many
lobsters lock. With two (a line through scattered points), show that two points
are pinned once the other n − 2 are placed. Keep it to the mean and a line;
more is a textbook chapter.

### 3. Application: samples and populations

Erik's framing is that a population has no uncertainty, so no parameter has to
be allowed for. The precise version:

- When the population mean μ is known, deviations are measured from a fixed
  point that doesn't depend on the data. All n deviations are free, and dividing
  the sum of squares by n gives an unbiased variance.
- When we estimate the mean from the same data, x̄ sits in the middle of the
  sample by construction. The sum of squares around x̄ is never larger than
  around any other point, including μ: `Σ(xᵢ − x̄)² ≤ Σ(xᵢ − μ)²`. So deviations
  from x̄ run small, and dividing by n underestimates the variance. Dividing by
  n − 1 corrects it on average (Bessel's correction).
- Caveat for accuracy: s² with n − 1 is unbiased for σ², but s itself is still
  slightly biased low. Say so in a sentence.

Demo: treat the reader's lobster shape as the population, with a known σ. Draw
many samples of a small n (3 or 5, where the gap is large) and pile up two
estimates side by side, the variance with n and with n − 1. The n pile centers
below σ² at about `(n − 1)/n · σ²`; the n − 1 pile centers on σ². A size
control shows the gap closing as n grows.

A second, single-sample view: slide a candidate center along the line and plot
the sum of squares. It bottoms out at x̄, below its value at μ.

These figures (the (n − 1)/n factor, the minimum at x̄) are math, not citable
facts, but cite a standard text for Bessel's correction and the bias of s.

## What is a sampling distribution?

The current "Why are sample means normally distributed for any population?"
page answers the central limit theorem question. It already has most of the
machinery (populations, samples, piles of means). Two options:

- **Split it.** A short fundamentals question, "What is a sampling
  distribution?", with the lobsters: one sample, its mean, another sample,
  another mean, then thousands piled up. The CLT page stays as a special topic
  about why that pile is normal.
- **Retitle it** to "What is a sampling distribution?" and keep the CLT as its
  later steps. Less work, but the title stops matching the steps about normality.

Recommendation: split, and reuse the existing simulation code rather than
copying it.

## What is a standard error?

The standard error is the standard deviation of a sampling distribution: how
much a statistic, like the mean, varies from sample to sample. It links straight
back to the SD page: the same calculation, applied to the pile of means instead
of the data.

Possible steps:

1. **Many sample means.** From the reader's lobster population, draw samples of
   size n and pile up their means (from the sampling distribution question).
2. **Their spread.** Compute the SD of the pile with the SD page's figure: the
   mean of the means, deviations, the band. Call it the standard error.
3. **The square-root rule.** Change n and watch the pile narrow: `SE = σ/√n`.
   Quadrupling n halves the SE.
4. **From one sample.** In practice we have one sample, so we estimate σ with s
   (dividing by n − 1, linking to degrees of freedom): `SE ≈ s/√n`.
5. **SD versus SE.** One short step on the common confusion: the SD describes
   the data, the SE describes the estimate.

## The index page: sections

Group the questions on the home page by subject, not one "special topics" bin:

- **Statistical fundamentals:** standard deviation, covariance, degrees of
  freedom, sampling distribution, standard error, why normal distributions show up in
  nature, why sample means are normally distributed.
- **Least squares regression:** what a regression line is, interaction effects.
- **Logistic regression:** what a logit is, conditional and marginal odds
  ratios, marginalization.
- **Later:** multilevel models, and more sections as questions arrive.

Bayes' rule fits none of these. Either fundamentals, or its own probability
section once it has company.

Implementation: a `sections` table (slug, title, position) and a `section_id`
on `concepts`, so a new section such as multilevel models is a row, not a code
change, and the editor can move a question between sections. The home page
lists sections in order with their questions under each. The `prerequisites`
field on `concepts` already exists and is unused; it could show "Read first:
What is a standard deviation?" on the later pages.

## Also planned

- "Why square deviations instead of taking absolute values?" Mean absolute
  deviation versus SD, with a contamination slider. Verify the efficiency
  figures before publishing.
