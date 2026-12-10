use laravel::db::{self, Json, Transaction, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .insert(values! {
            slug: "odds-ratio-collapsibility",
            title: "Why does adjusting for a covariate change an odds ratio in a randomized trial?",
            summary: "The odds ratio within subgroups differs from the odds ratio in the pooled data even when there is no confounding. The below simulation shows why with exact tables and simulated trials.",
            position: 5,
            simulations: Json(vec!["trial"]),
            component: "Concepts/OddsRatioCollapsibility",
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
