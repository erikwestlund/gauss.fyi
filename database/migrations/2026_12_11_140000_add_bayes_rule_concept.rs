use laravel::db::{self, Json, Transaction, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .insert(values! {
            slug: "bayes-rule",
            title: "How does Bayes' rule combine a base rate with new evidence?",
            summary: "Bayes' rule gives the probability of a hypothesis after new evidence. It weighs how common the hypothesis was beforehand against how well the evidence fits it. The below walkthrough applies it to Tversky and Kahneman's description of Steve, a shy and tidy man who is either a librarian or a farmer.",
            position: 8,
            simulations: Json(vec!["librarian-or-farmer"]),
            component: "Concepts/BayesRule",
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
