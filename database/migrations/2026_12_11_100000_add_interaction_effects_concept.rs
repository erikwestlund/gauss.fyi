use laravel::db::{self, Json, Transaction, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .insert(values! {
            slug: "interaction-effects",
            title: "What does an interaction coefficient mean?",
            summary: "In a regression with a product term the slope of one predictor depends on the value of another. The below simulation demonstrates what each coefficient means with blood pressure, age, and sex from a national health survey.",
            position: 4,
            simulations: Json(vec!["blood-pressure"]),
            component: "Concepts/InteractionEffects",
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
