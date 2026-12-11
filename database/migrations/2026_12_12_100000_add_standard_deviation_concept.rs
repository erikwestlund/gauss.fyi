use laravel::db::{self, Json, Transaction, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    let concept_id: i64 = db::table("concepts")
        .insert_get_id(
            values! {
                slug: "standard-deviation",
                title: "What is a standard deviation?",
                summary: "A standard deviation measures how far a set of numbers spreads out from its mean. Make a small data set, then build the measure one step at a time: the center, each value's distance from it, and a typical distance.",
                position: 0,
                simulations: Json(vec!["spread"]),
                component: "Concepts/StandardDeviation",
                tags: Json(vec!["descriptive-statistics", "distributions"]),
                created_at: laravel::now(),
                updated_at: laravel::now(),
            },
            "id",
        )
        .await?;

    db::table("concept_pages")
        .insert(values! {
            concept_id: concept_id,
            slug: "spread",
            position: 0,
            label: "Spread",
            has_draft: false,
            published_at: laravel::now(),
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
