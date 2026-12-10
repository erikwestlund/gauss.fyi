use laravel::db::{self, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("additive-processes"))
        .update(values! {
            slug: "normal-in-nature",
            title: "Why do normal distributions show up in nature?",
            summary: "Small, random differences over time produce bell curves. Below are three simulations showing how it works.",
            component: "Concepts/NormalInNature",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
