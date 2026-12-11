use laravel::db::{self, Transaction, col, values};

// The home page groups questions into sections, in this order. Logits come
// first in logistic regression, since the other two pages build on them.
const SECTIONS: &[(&str, &str, &[&str])] = &[
    (
        "fundamentals",
        "Statistical fundamentals",
        &[
            "standard-deviation",
            "normal-distributions-in-nature",
            "sampling-distributions",
            "bayes-rule",
        ],
    ),
    (
        "least-squares-regression",
        "Least squares regression",
        &["linear-regression", "interaction-effects"],
    ),
    (
        "logistic-regression",
        "Logistic regression",
        &["logit", "odds-ratio-collapsibility", "marginalization"],
    ),
];

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("sections", |table| {
            table.id();
            table.string("slug").unique();
            table.string("title");
            table.integer("position").default(0);
            table.timestamps();
        })
        .await?;

    tx.schema()
        .alter("concepts", |table| {
            table.foreign_id("section_id").nullable().references("sections").null_on_delete();
        })
        .await?;

    let mut position = 0;
    for (section_position, (slug, title, concepts)) in SECTIONS.iter().enumerate() {
        let section_id: i64 = db::table("sections")
            .insert_get_id(
                values! {
                    slug: *slug,
                    title: *title,
                    position: section_position as i32,
                    created_at: laravel::now(),
                    updated_at: laravel::now(),
                },
                "id",
            )
            .await?;

        for concept in *concepts {
            db::table("concepts")
                .filter(col("slug").eq(*concept))
                .update(values! { section_id: section_id, position: position, updated_at: laravel::now() })
                .await?;
            position += 1;
        }
    }

    Ok(())
}
