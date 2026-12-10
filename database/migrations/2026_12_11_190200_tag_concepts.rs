use laravel::db::{self, Json, Transaction, col, values};

const CONCEPT_TAGS: &[(&str, &[&str])] = &[
    ("normal-distributions-in-nature", &["distributions", "normal-distribution"]),
    ("sampling-distributions", &["distributions", "sampling", "inference"]),
    ("linear-regression", &["regression", "distributions", "inference"]),
    ("interaction-effects", &["regression", "interaction-effects", "inference"]),
    ("odds-ratio-collapsibility", &["regression", "odds-ratios", "marginal-effects"]),
    ("marginalization", &["regression", "marginal-effects", "odds-ratios"]),
    ("bayes-rule", &["bayes", "probability"]),
];

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    for &(slug, tags) in CONCEPT_TAGS {
        let tags: Vec<String> = tags.iter().map(|tag| (*tag).to_string()).collect();

        db::table("concepts")
            .filter(col("slug").eq(slug))
            .update(values! {
                tags: Json(tags),
                updated_at: laravel::now(),
            })
            .await?;
    }

    Ok(())
}
