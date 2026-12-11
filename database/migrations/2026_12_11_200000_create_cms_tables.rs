use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("concept_pages", |table| {
            table.id();
            table.foreign_id("concept_id").constrained().cascade_on_delete();
            table.string("slug");
            table.integer("position").default(0);
            table.string("label");
            table.string("title").nullable();
            table.text("summary").nullable();
            table.string("draft_title").nullable();
            table.text("draft_summary").nullable();
            table.boolean("has_draft").default(false);
            table.timestamp("published_at").nullable();
            table.timestamps();

            table.unique(["concept_id", "slug"]);
            table.index(["concept_id", "position"]);
        })
        .await?;

    tx.schema()
        .create("content_blocks", |table| {
            table.id();
            table.foreign_id("concept_page_id").constrained().cascade_on_delete();
            table.string("block_key");
            table.integer("position").default(0);
            table.string("label");
            table.string("title");
            table.text("body");
            table.string("draft_label").nullable();
            table.string("draft_title").nullable();
            table.text("draft_body").nullable();
            table.json("slots").default("[]");
            table.boolean("has_draft").default(false);
            table.timestamps();

            table.unique(["concept_page_id", "block_key"]);
            table.index(["concept_page_id", "position"]);
        })
        .await?;

    tx.schema()
        .create("content_revisions", |table| {
            table.id();
            table.foreign_id("concept_page_id").constrained().cascade_on_delete();
            table.string("action");
            table.string("source");
            table.text("note").nullable();
            table.json("snapshot");
            table.timestamp("created_at");

            table.index(["concept_page_id", "created_at"]);
        })
        .await
}
