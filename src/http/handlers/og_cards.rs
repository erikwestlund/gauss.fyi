use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Deserialize;

use crate::models::Concept;

// The 1200×630 sharing images are screenshots of these pages, taken by
// `npm run og:images` and committed to `public/og/`. They exist only locally.

#[derive(Deserialize)]
pub struct CardParams {
    simulation: String,
}

/// The site's own card, `/og/home.png`.
pub async fn index() -> laravel::Result<Page> {
    only_locally()?;

    Ok(inertia::render(
        "Og/Card",
        props! { concept => None::<()>, simulation => None::<()> },
    ))
}

/// A simulation's card, `/og/{concept}/{simulation}.png`.
pub async fn show(concept: Concept, Params(params): Params<CardParams>) -> laravel::Result<Page> {
    only_locally()?;
    laravel::abort_if(!concept.simulations.contains(&params.simulation), 404)?;

    Ok(inertia::render(
        "Og/Card",
        props! { concept, simulation => params.simulation },
    ))
}

fn only_locally() -> laravel::Result<()> {
    laravel::abort_if(!laravel::config().app.env.is_local(), 404)
}
