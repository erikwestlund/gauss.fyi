use laravel::head::schema::{Thing, WebSite};
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::url;

use crate::cms;
use crate::features;
use crate::http::middleware::is_editor_session;
use crate::models::{Concept, summarize_tags};
use crate::seo;

#[laravel::query]
pub struct DraftQuery {
    pub draft: Option<String>,
}

pub async fn index() -> laravel::Result<Page> {
    let concepts = features::visible_concepts().await?;
    let tags = summarize_tags(&concepts);
    head::merge(
        Head::new()
            .canonical_url("/")
            .meta("og:url", url::to("/"))
            .schema(
                WebSite::new()
                    .name(seo::SITE_NAME)
                    .url(url::to("/"))
                    .set("description", seo::SITE_DESCRIPTION)
                    .set("inLanguage", "en")
                    .set("author", seo::author()),
            )
            .schema(
                Thing::new("ItemList").set(
                    "itemListElement",
                    concepts
                        .iter()
                        .filter_map(|concept| concept.simulations.first().map(|first| (concept, first)))
                        .enumerate()
                        .map(|(index, (concept, first))| {
                            Thing::new("ListItem")
                                .set("position", index + 1)
                                .set("name", &concept.title)
                                .set("url", url::to(&format!("/concepts/{}/{first}", concept.slug)))
                        })
                        .collect::<Vec<_>>(),
                ),
            ),
    );

    Ok(inertia::render("Concepts/Index", props! { concepts, tags }))
}

// The page settles on its first simulation's URL, so that URL is canonical.
pub async fn show(concept: Concept, session: Session, Query(query): Query<DraftQuery>) -> laravel::Result<Page> {
    let previewing_draft = is_editor_session(&session) && query.draft.as_deref() == Some("1");
    laravel::abort_if(
        !previewing_draft && !features::is_topic_enabled(&concept.slug).await?,
        404,
    )?;

    let content = cms::load_concept_content(concept.id, previewing_draft).await?;
    if let Some(first) = concept.simulations.first() {
        head::merge(cms::simulation_head(&concept, first, &content));
    }

    Ok(inertia::render(
        concept.component.clone(),
        props! {
            concept,
            simulation => None::<()>,
            exploration => None::<()>,
            content,
            previewingDraft => previewing_draft,
        },
    ))
}
