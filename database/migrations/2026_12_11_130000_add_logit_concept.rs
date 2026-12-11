use laravel::db::{self, Json, Transaction, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .insert(values! {
            slug: "logit",
            title: "What is a logit?",
            summary: "A logit is the natural logarithm of the odds. The below simulation converts probabilities into odds and log-odds, showing why logistic regression fits a straight line on the log-odds scale.",
            position: 7,
            simulations: Json(vec!["log-odds"]),
            component: "Concepts/Logit",
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
