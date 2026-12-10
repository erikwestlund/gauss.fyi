use laravel::head::schema::WebSite;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::url;

use crate::models::Concept;

pub async fn index() -> laravel::Result<Page> {
    let concepts = Concept::query().order_by(Concept::position.asc()).get().await?;
    head::merge(
        Head::new()
            .canonical_url("/")
            .schema(WebSite::new().name("gauss.fyi").url(url::to("/"))),
    );

    Ok(inertia::render("Concepts/Index", props! { concepts }))
}

// The page settles on its first simulation's URL, so that URL is canonical.
pub async fn show(concept: Concept) -> Page {
    head::merge(concept.head(concept.simulations.first().map(String::as_str)));

    inertia::render(
        concept.component.clone(),
        props! { concept, simulation => None::<()>, exploration => None::<()> },
    )
}
