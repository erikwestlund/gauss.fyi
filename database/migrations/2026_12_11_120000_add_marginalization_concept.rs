use laravel::db::{self, Json, Transaction, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .insert(values! {
            slug: "marginalization",
            title: "What does it mean to marginalize?",
            summary: "To marginalize is to average over the variables left out of a question. The simulation below fits a logistic regression to simulated people, predicts each person's risk with and without treatment, and averages the predictions into a marginal risk difference.",
            position: 6,
            simulations: Json(vec!["treatment-study"]),
            component: "Concepts/Marginalization",
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
