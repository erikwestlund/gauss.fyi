use laravel::db::{self, Json, Transaction, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .insert(values! {
            slug: "linear-regression",
            title: "What does a regression line describe?",
            summary: "A regression line gives the mean of one quantity at each value of another. The model puts a normal distribution around that mean. The below simulation shows those distributions with Francis Galton's records of the heights of parents and their children.",
            position: 3,
            simulations: Json(vec!["heights"]),
            component: "Concepts/LinearRegression",
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
