use laravel::db::Transaction;
use laravel::model::update;

use crate::models::Concept;

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    let mut concept = Concept::query()
        .filter(Concept::slug.eq("normal-in-nature"))
        .first_or_fail()
        .await?;

    update!(concept {
        summary: "Small, random differences over time produce normal curves. The below simulations demonstrate how in different contexts.",
    })
    .await?;

    Ok(())
}
