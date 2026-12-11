use laravel::db::{self, Json, Transaction, values};

// Site pages, such as About, are CMS pages that belong to no question.
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("concept_pages", |table| {
            table.foreign_id("concept_id").nullable().change();
        })
        .await?;

    let page_id: i64 = db::table("concept_pages")
        .insert_get_id(
            values! {
                slug: "about",
                position: 0,
                label: "About",
                has_draft: false,
                published_at: laravel::now(),
                created_at: laravel::now(),
                updated_at: laravel::now(),
            },
            "id",
        )
        .await?;

    for (position, (block_key, label, title, body)) in ABOUT.iter().enumerate() {
        db::table("content_blocks")
            .insert(values! {
                concept_page_id: page_id,
                block_key: *block_key,
                position: position as i32,
                label: *label,
                title: *title,
                body: *body,
                slots: Json(Vec::<String>::new()),
                has_draft: false,
                created_at: laravel::now(),
                updated_at: laravel::now(),
            })
            .await?;
    }

    Ok(())
}

const ABOUT: &[(&str, &str, &str, &str)] = &[
    (
        "intro",
        "Intro",
        "About gauss.fyi",
        "gauss.fyi is a set of interactive walkthroughs and explainers of statistical concepts. Each page answers one question in steps. It combines statistical computation that runs in the browser with visualizations built with D3.js.

gauss.fyi was created by [Erik Westlund](https://erik-westlund.academic.page).",
    ),
    (
        "under-construction",
        "Under construction",
        "Under construction",
        "gauss.fyi is under construction. Pages, wording, and simulations may change.",
    ),
    (
        "ai-statement",
        "AI statement",
        "AI statement",
        "Large language models were used to write the code for this web site and all the simulations and explorations in it. AI tools enabled me to create the interactive visuals, which are in many cases very technically complex. Without these tools, I would personally never have the time to produce them; in some cases, I question whether I’d have the ability. A goal of this web site is to show that AI tools can allow teachers to create ambitious, interactive, and fun explorations of topics that would otherwise be out of reach.

AI was used to generate the starting point for some of the writing on this site. In all cases, I have carefully reviewed this text. In nearly all cases the text itself is edited and reworked to meet my standards.

I try to cite a source for every factual claim outside statistical methodology. These sources are all systematically verified. If I have made a mistake when citing a source or misinterpreted any paper, please [let me know](mailto:erik@pequod.sh).",
    ),
    (
        "tech-stack",
        "Tech stack",
        "Tech stack",
        "- **Simulations:** a statistics engine written in [Rust](https://www.rust-lang.org) and compiled to [WebAssembly](https://webassembly.org). Every simulation runs in the reader's browser. Large runs use a background worker. The engine uses the [`rand`](https://crates.io/crates/rand) and [`statrs`](https://crates.io/crates/statrs) crates.
- **Web framework:** [Laravel for Rust](https://laravel.com/rust).
- **Server:** [nginx](https://nginx.org).
- **Pages:** [React](https://react.dev) and [TypeScript](https://www.typescriptlang.org) through [Inertia](https://inertiajs.com). Pages render on the server and then in the browser. Styling is [Tailwind CSS](https://tailwindcss.com).
- **Charts and math:** hand-drawn shapes from [rough.js](https://roughjs.com), scales from [D3](https://d3js.org), and equations typeset with [KaTeX](https://katex.org).
- **Source:** the code is in the [gauss.fyi repository on GitHub](https://github.com/gauss-fyi/gauss.fyi) under the MIT license.",
    ),
];
