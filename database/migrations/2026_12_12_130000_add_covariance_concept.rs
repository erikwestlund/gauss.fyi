use laravel::db::{self, Json, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    let section_id: Option<i64> = db::table("sections")
        .filter(col("slug").eq("fundamentals"))
        .value("id")
        .await?;

    // Covariance comes right after the standard deviation.
    db::table("concepts")
        .filter(col("position").ge(1))
        .increment("position", 1)
        .await?;

    let concept_id: i64 = db::table("concepts")
        .insert_get_id(
            values! {
                slug: "covariance",
                title: "What is covariance?",
                summary: "How two measures of the same things vary together, built from the products of their deviations.",
                position: 1,
                section_id: section_id,
                simulations: Json(vec!["paired-data"]),
                component: "Concepts/Covariance",
                tags: Json(vec!["descriptive-statistics", "regression"]),
                created_at: laravel::now(),
                updated_at: laravel::now(),
            },
            "id",
        )
        .await?;

    db::table("concept_pages")
        .insert(values! {
            concept_id: concept_id,
            slug: "paired-data",
            position: 0,
            label: "Paired data",
            has_draft: false,
            published_at: laravel::now(),
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
