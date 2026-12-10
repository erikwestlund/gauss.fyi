use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("explorations", |table| {
            table.string("id").length(16).primary();
            table.foreign_id("concept_id").constrained().cascade_on_delete();
            table.json("state");
            table.big_integer("seed");
            table.timestamps();
        })
        .await
}
