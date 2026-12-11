use laravel::db::{self, Transaction, col, values};

// Summaries now appear only on question cards and in search and sharing
// descriptions, so each is one short sentence. Every title is a question.
const SUMMARIES: &[(&str, &str)] = &[
    (
        "standard-deviation",
        "The typical distance of a set of values from their mean, built step by step from data you make.",
    ),
    (
        "normal-distributions-in-nature",
        "Small random differences that add up over time produce normal curves, shown in three simulations.",
    ),
    (
        "sampling-distributions",
        "Means of random samples follow a near-normal curve even when the population is far from normal.",
    ),
    (
        "linear-regression",
        "A regression line traces conditional means, with a normal distribution at every point along it.",
    ),
    (
        "interaction-effects",
        "When two independent variables interact, the slope of one depends on the value of the other.",
    ),
    (
        "odds-ratio-collapsibility",
        "Odds ratios within subgroups differ from the pooled odds ratio even without confounding.",
    ),
    (
        "marginalization",
        "Marginalizing averages over a variable instead of holding it constant.",
    ),
    (
        "logit",
        "A logit is the log of the odds, the scale on which logistic regression is a straight line.",
    ),
    (
        "bayes-rule",
        "Bayes' rule combines a base rate with new evidence, shown with the librarian-or-farmer problem.",
    ),
];

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    for (slug, summary) in SUMMARIES {
        db::table("concepts")
            .filter(col("slug").eq(*slug))
            .update(values! { summary: *summary, updated_at: laravel::now() })
            .await?;
    }

    db::table("concepts")
        .filter(col("slug").eq("bayes-rule"))
        .update(values! {
            title: "How does Bayes' rule update a probability?",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
