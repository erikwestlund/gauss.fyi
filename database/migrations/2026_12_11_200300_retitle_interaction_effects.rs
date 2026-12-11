use laravel::db::{self, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("interaction-effects"))
        .update(values! {
            title: "How do interaction effects work in regression?",
            summary: "When two independent variables interact, the slope of one depends on the value of the other. Explore how interaction effects work using blood pressure, age, and sex data from a national health survey.",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
