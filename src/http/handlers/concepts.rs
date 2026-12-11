use laravel::head::schema::WebSite;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::url;

use crate::cms;
use crate::features;
use crate::http::middleware::is_editor_session;
use crate::models::{Concept, summarize_tags};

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
            .schema(WebSite::new().name("gauss.fyi").url(url::to("/"))),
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
    head::merge(concept.head(concept.simulations.first().map(String::as_str)));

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
