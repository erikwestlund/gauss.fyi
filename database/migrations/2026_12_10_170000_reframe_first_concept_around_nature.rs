use laravel::db::Transaction;
use laravel::model::update;

use crate::models::Concept;

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    let mut concept = Concept::query()
        .filter(Concept::slug.eq("additive-processes"))
        .first_or_fail()
        .await?;

    update!(concept {
        slug: "normal-in-nature",
        title: "Why do normal distributions show up in nature?",
        summary: "Small, random differences over time produce bell curves. Below are three simulations showing how it works.",
        component: "Concepts/NormalInNature",
    })
    .await?;

    Ok(())
}
