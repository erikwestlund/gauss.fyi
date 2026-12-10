use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("concepts", |table| {
            table.id();
            table.string("slug").unique();
            table.string("title");
            table.text("summary");
            table.integer("position");
            table.json("prerequisites").default("[]");
            table.string("component");
            table.timestamps();

            table.index(["position"]);
        })
        .await
}
