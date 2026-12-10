use laravel::db::{self, Json, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("normal-in-nature"))
        .update(values! {
            slug: "normal-distributions-in-nature",
            simulations: Json(vec!["measurement", "genetics", "diffusion"]),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
