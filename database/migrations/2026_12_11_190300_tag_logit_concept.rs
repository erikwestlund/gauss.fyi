use laravel::db::{self, Json, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("logit"))
        .update(values! {
            tags: Json(vec!["regression", "odds-ratios", "probability"]),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
