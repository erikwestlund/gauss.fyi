use laravel::db::{self, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("normal-in-nature"))
        .update(values! {
            summary: "Small, random differences over time produce normal curves. The below simulations demonstrate how in different contexts.",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
