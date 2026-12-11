use laravel::head::schema::Breadcrumbs;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::url;
use serde::{Deserialize, Serialize};

use crate::features;
use crate::models::{summarize_tags, tag_label};

#[derive(Deserialize)]
pub struct TagParams {
    tag: String,
}

#[derive(Serialize)]
struct TagDetail {
    slug: String,
    label: String,
}

pub async fn index() -> laravel::Result<Page> {
    let concepts = features::visible_concepts().await?;
    let tags = summarize_tags(&concepts);

    head::merge(
        Head::new()
            .title("Tags")
            .description("Browse gauss.fyi questions by tag.")
            .canonical_url("/tags")
            .meta("og:url", url::to("/tags"))
            .schema(
                Breadcrumbs::new()
                    .item("Questions", url::to("/"))
                    .item("Tags", url::to("/tags")),
            ),
    );

    Ok(inertia::render("Tags/Index", props! { tags }))
}

pub async fn show(Params(params): Params<TagParams>) -> laravel::Result<Page> {
    let visible = features::visible_concepts().await?;
    let tags = summarize_tags(&visible);
    let concepts: Vec<_> = visible
        .into_iter()
        .filter(|concept| concept.tags.iter().any(|tag| tag == &params.tag))
        .collect();

    laravel::abort_if(concepts.is_empty(), 404)?;

    let label = tag_label(&params.tag);
    let path = format!("/tags/{}", params.tag);
    let description = format!("Interactive statistics walkthroughs tagged {label} on gauss.fyi.");

    head::merge(
        Head::new()
            .title(&label)
            .description(&description)
            .canonical_url(&path)
            .meta("og:url", url::to(&path))
            .schema(
                Breadcrumbs::new()
                    .item("Questions", url::to("/"))
                    .item("Tags", url::to("/tags"))
                    .item(&label, url::to(&path)),
            ),
    );

    let tag = TagDetail {
        slug: params.tag,
        label,
    };

    Ok(inertia::render("Tags/Show", props! { tag, concepts, tags }))
}
