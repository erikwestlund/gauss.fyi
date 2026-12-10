use laravel::db::{self, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("sampling-distributions"))
        .update(values! {
            summary: "Means of random samples follow a distribution close to a normal curve even when the population is far from normal. The below simulation demonstrates how with real data and populations drawn by hand.",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
