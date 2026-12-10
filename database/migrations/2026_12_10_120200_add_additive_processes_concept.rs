use laravel::db::Transaction;
use laravel::db::Json;
use laravel::model::create;

use crate::models::Concept;

pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    create!(Concept {
        slug: "additive-processes",
        title: "Where normal distributions come from",
        summary: "Add up many small, independent shocks and the total settles into a bell curve, whatever the shocks look like. Change the shocks and the number of them, and watch how fast the sum becomes normal.",
        position: 1,
        prerequisites: Json(Vec::<String>::new()),
        component: "Concepts/AdditiveProcesses",
    })
    .await?;

    Ok(())
}
