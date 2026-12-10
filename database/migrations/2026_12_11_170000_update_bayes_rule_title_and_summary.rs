use laravel::db::{self, Transaction, col, values};

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .filter(col("slug").eq("bayes-rule"))
        .update(values! {
            title: "Updating probabilities with Bayes' rule",
            summary: "Bayes' rule gives the probability of a hypothesis after new evidence. It combines how common the hypothesis was beforehand with how well the evidence fits it. The below walkthrough applies it to Tversky and Kahneman's description of Steve, a shy and tidy man who is either a librarian or a farmer.",
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
