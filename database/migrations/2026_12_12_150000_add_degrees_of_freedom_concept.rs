use laravel::db::{self, Json, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    let section_id: Option<i64> = db::table("sections")
        .filter(col("slug").eq("fundamentals"))
        .value("id")
        .await?;

    // Degrees of freedom come right after covariance.
    db::table("concepts")
        .filter(col("position").ge(2))
        .increment("position", 1)
        .await?;

    let concept_id: i64 = db::table("concepts")
        .insert_get_id(
            values! {
                slug: "degrees-of-freedom",
                title: "What are degrees of freedom?",
                summary: "How many values are free to vary once something has been estimated from them.",
                position: 2,
                section_id: section_id,
                simulations: Json(vec!["free-values"]),
                component: "Concepts/DegreesOfFreedom",
                tags: Json(vec!["descriptive-statistics", "inference"]),
                created_at: laravel::now(),
                updated_at: laravel::now(),
            },
            "id",
        )
        .await?;

    db::table("concept_pages")
        .insert(values! {
            concept_id: concept_id,
            slug: "free-values",
            position: 0,
            label: "Free values",
            has_draft: false,
            published_at: laravel::now(),
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
