use laravel::head::schema::WebSite;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::url;

use crate::features;
use crate::models::{Concept, summarize_tags};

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
pub async fn show(concept: Concept) -> laravel::Result<Page> {
    laravel::abort_if(!features::is_topic_enabled(&concept.slug).await?, 404)?;
    head::merge(concept.head(concept.simulations.first().map(String::as_str)));

    Ok(inertia::render(
        concept.component.clone(),
        props! { concept, simulation => None::<()>, exploration => None::<()> },
    ))
}
