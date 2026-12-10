use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("concepts", |table| {
            table.json("tags").default("[]");
        })
        .await
}
