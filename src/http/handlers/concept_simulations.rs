use laravel::head;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Deserialize;

use crate::features;
use crate::models::Concept;

#[derive(Deserialize)]
pub struct SimulationParams {
    simulation: String,
}

/// One simulation of a concept page, such as `/concepts/normal-distributions-in-nature/genetics`.
pub async fn show(concept: Concept, Params(params): Params<SimulationParams>) -> laravel::Result<Page> {
    laravel::abort_if(!features::is_topic_enabled(&concept.slug).await?, 404)?;
    laravel::abort_if(!concept.simulations.contains(&params.simulation), 404)?;
    head::merge(concept.head(Some(&params.simulation)));

    Ok(inertia::render(
        concept.component.clone(),
        props! { concept, simulation => params.simulation, exploration => None::<()> },
    ))
}
