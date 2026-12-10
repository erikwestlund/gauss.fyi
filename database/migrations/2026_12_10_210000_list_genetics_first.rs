use laravel::db::{self, Json, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("normal-distributions-in-nature"))
        .update(values! {
            simulations: Json(vec!["genetics", "measurement", "diffusion"]),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
