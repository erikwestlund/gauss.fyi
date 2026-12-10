# Plan: collapsibility of marginal and conditional odds ratios

Status: sketch for Erik's review. Not started. Every source below must be found, read, and verified through the `citations` skill before any claim reaches a page. Nothing here has been verified yet.

## Question and title

Working title: "Why does adjusting for a covariate change an odds ratio in a randomized trial?" Erik edits titles.

The page teaches that the odds ratio is noncollapsible. Even with no confounding, the odds ratio within strata of a covariate (conditional) differs from the odds ratio ignoring it (marginal) whenever the covariate affects the outcome. Neither is biased, because they estimate different quantities. Risk differences and risk ratios don't behave this way when there is no confounding.

## Steps

1. **Probability, odds, and the odds ratio.** One group with an outcome probability p, its odds p/(1 − p), and the odds ratio between two groups. A slider shows how odds and probability diverge as p grows.
2. **A trial with two strata.** Treatment X is randomized, so it is independent of a covariate Z, such as a low-risk and a high-risk group. The odds ratio for X is the same in both strata, for example 3. Each stratum is shown as a 2×2 table and as an area chart.
3. **Pool the strata.** The pooled 2×2 table gives a marginal odds ratio closer to 1 than the stratum odds ratios, even though Z isn't a confounder: its distribution is the same in both arms. Show the exact numbers from the table.
4. **Risk difference and risk ratio.** For comparison, the marginal risk difference and risk ratio equal a weighted average of the stratum values. They collapse.
5. **Why it happens.** Draw the logistic curve for each stratum. The marginal probability in each arm is the average of the stratum probabilities. That average curve is not a logistic curve with the same slope, so its odds ratio is smaller.
   - The reader drags how strongly Z affects the outcome. The gap grows with Z's effect and disappears when Z has no effect.
6. **Noncollapsibility and confounding are separate.** A second slider associates Z with X, which creates confounding. Two quantities update side by side:
   - the change in the odds ratio from noncollapsibility
   - the change from confounding

   Then the slider returns to 0.
7. **Estimates from simulated trials.** Simulate many trials and fit logistic regression with and without Z. The two estimates have distributions centered at different values. Both are valid estimates of different quantities: the conditional and the marginal odds ratio.
8. **Related.** The hazard ratio is also noncollapsible. Mention it only with a verified source.

## Numbers

The page needs a worked example with exact values. Compute it in the engine, and state it on the page as constructed, unless a published trial example can be verified and used.

## Sources to find and verify

- Greenland, Robins, and Pearl (1999), "Confounding and collapsibility in causal inference" (Statistical Science).
- Gail, Wieand, and Piantadosi (1984), on biased estimates of treatment effect when covariates are omitted from nonlinear regressions (Biometrika).
- Daniel, Zhang, and Farewell (2021), on comparing noncollapsible effect estimators across adjustment sets (Biometrical Journal).
- A source for the hazard ratio's noncollapsibility, if step 8 stays.

## Engine

- Exact marginal and conditional odds ratios, risk differences, and risk ratios from the stratum probabilities.
- Simulated trials, with logistic regression by iteratively reweighted least squares (shared with the interaction page).
- Native tests against hand-computed tables.

## Visuals

- 2×2 tables drawn as area charts, per stratum and pooled.
- Stratum and marginal probability curves.
- Two estimate distributions from simulated trials, each with its target marked.
