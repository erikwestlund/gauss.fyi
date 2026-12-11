use laravel::db::{self, Transaction, col, values};

// Summary edits from the writing review.
const SUMMARIES: &[(&str, &str)] = &[
    (
        "standard-deviation",
        "A standard deviation measures the typical distance of a set of values from their mean.",
    ),
    (
        "sampling-distributions",
        "Means of random samples follow a near-normal distribution even when the population is far from normal.",
    ),
    (
        "covariance",
        "Covariance quantifies how two measures vary together by averaging the products of their deviations.",
    ),
];

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    for (slug, summary) in SUMMARIES {
        db::table("concepts")
            .filter(col("slug").eq(*slug))
            .update(values! { summary: *summary, updated_at: laravel::now() })
            .await?;
    }

    Ok(())
}
