use laravel::db::{self, Transaction, values};

// Data migrations write through the query builder, not the Concept model, so
// they keep working as the model gains columns in later migrations.
pub async fn migrate(_tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::table("concepts")
        .insert(values! {
            slug: "additive-processes",
            title: "Where normal distributions come from",
            summary: "Add up many small, independent shocks and the total settles into a bell curve, whatever the shocks look like. Change the shocks and the number of them, and watch how fast the sum becomes normal.",
            position: 1,
            component: "Concepts/AdditiveProcesses",
            created_at: laravel::now(),
            updated_at: laravel::now(),
        })
        .await?;

    Ok(())
}
