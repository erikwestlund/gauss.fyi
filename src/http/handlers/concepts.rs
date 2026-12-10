use laravel::inertia::{self, Page, props};

use crate::models::Concept;

pub async fn index() -> laravel::Result<Page> {
    let concepts = Concept::query().order_by(Concept::position.asc()).get().await?;

    Ok(inertia::render("Concepts/Index", props! { concepts }))
}

pub async fn show(concept: Concept) -> Page {
    inertia::render(
        concept.component.clone(),
        props! { concept, simulation => None::<()>, exploration => None::<()> },
    )
}
