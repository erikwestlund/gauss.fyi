use laravel::db::{self, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("sampling-distributions"))
        .update(values! {
            title: "Why are sample means normally distributed for any population?",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
