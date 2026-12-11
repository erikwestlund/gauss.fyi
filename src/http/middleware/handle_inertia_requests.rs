use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::features;
use crate::models::simulation_label;

pub struct HandleInertiaRequests;

/// A topic in the site menu, with links to each of its simulations.
#[derive(Serialize)]
struct Topic {
    slug: String,
    title: String,
    simulations: Vec<Simulation>,
}

#[derive(Serialize)]
struct Simulation {
    slug: String,
    label: String,
}

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let topics: Vec<Topic> = features::visible_concepts()
            .await?
            .into_iter()
            .map(|concept| Topic {
                simulations: concept
                    .simulations
                    .iter()
                    .map(|slug| Simulation {
                        label: simulation_label(slug),
                        slug: slug.clone(),
                    })
                    .collect(),
                slug: concept.slug,
                title: concept.title,
            })
            .collect();

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            error => request.session().ok().and_then(|session| session.get::<String>("error")),
            isEditor => request.session().ok().is_some_and(crate::http::middleware::is_editor_session),
            topics,
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
