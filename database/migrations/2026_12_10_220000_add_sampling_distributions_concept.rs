use laravel::db::{self, Json, Transaction, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .insert(values! {
            slug: "sampling-distributions",
            title: "Why are averages normally distributed?",
            summary: "Averages of random samples follow a distribution close to a normal curve even when the population is far from normal. The below simulation demonstrates how with real data and populations drawn by hand.",
            position: 2,
            simulations: Json(vec!["averages"]),
            component: "Concepts/SamplingDistributions",
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
