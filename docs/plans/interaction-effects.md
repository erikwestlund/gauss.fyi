# Plan: interpreting interaction effects

Status: sketch for Erik's review. Not started. Every source below must be found, read, and verified through the `citations` skill before any claim reaches a page. Nothing here has been verified yet.

## Question and title

Working title: "What does an interaction coefficient mean?" Erik edits titles.

The page teaches that, in a model with an interaction, the effect of one predictor depends on the value of another, and that each coefficient answers a narrower question than it appears to.

It builds on the linear regression page, where each combination of predictor values has a conditional mean with a normal distribution around it.

## Model

E[Y | X, Z] = β₀ + β₁X + β₂Z + β₃XZ, with normal errors of SD σ.

The slope of X is β₁ + β₃Z. It changes with Z, and that is the whole idea.

## Steps

1. **No interaction.** Two predictors and no product term. The lines for different values of Z are parallel, and the effect of X is the same at every Z. The Gaussian slices from the regression page appear at any (x, z) the reader picks.
2. **Add the product term.** The reader drags β₃. The lines fan out, and the slope of X becomes β₁ + β₃Z, shown live.
3. **What β₁ means.** β₁ is the slope of X at Z = 0, and nothing more. A Z slider shows the slope at every value.
   - **Centering:** a toggle centers Z. β₁ changes, but the fitted lines and every prediction stay the same, which shows that β₁ depends on where Z = 0 is.
4. **A continuous moderator.** A plot of the slope of X against Z (simple slopes), with its confidence band. The band marks the values of Z where the slope's interval excludes zero (the Johnson–Neyman region).
5. **Estimating β₃.** Simulate data from the reader's parameters, fit by least squares, and repeat. The spread of the β₃ estimates is wider than the spread of the main-effect estimates at the same sample size. State the size of the gap only from a verified source, or show it from the simulation.
6. **Scale matters.** A logistic model with no product term on the log-odds scale still shows differences in probability that vary with Z. A product term on the log-odds scale doesn't fix the size or even the sign of the interaction on the probability scale. Show both scales side by side, with average marginal effects on the probability scale.

## Real data

Candidates, which need a verifiable public source:
- blood pressure by age and sex (NHANES)
- hourly wages by years of education and sex (CPS)

Pick whichever has a clean, citable dataset. If none works, simulate with values taken from a published model and say so.

## Sources to find and verify

- Ai and Norton (2003), on interaction terms in logit and probit models (Economics Letters).
- VanderWeele and Knol (2014), a tutorial on interaction (Epidemiologic Methods).
- A standard source for simple slopes and the Johnson–Neyman technique.

## Engine

- Least squares with a product term for the linear steps. The regression page's OLS code should cover it.
- Logistic regression by iteratively reweighted least squares for step 6, with native tests against known fits.
- Average marginal effects computed by the engine, not the page.

## Visuals

- A fan of lines with Gaussian slices.
- The slope-of-X-by-Z plot with its band.
- A two-panel view of the log-odds and probability scales in step 6.
- A context bar that shows the current Z and what the slope means at it.
