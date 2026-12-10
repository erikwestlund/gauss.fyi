use laravel::db::{self, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("linear-regression"))
        .update(values! {
            summary: "A regression line gives the mean of one quantity at each value of another. The model puts a normal distribution around that mean. The below simulation shows those distributions with Nancy Howell's records of the heights and weights of !Kung San adults.",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
