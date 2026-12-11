use laravel::db;
use laravel::head::{self, Robots};
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::str;
use laravel::validation::{Field, InputValue, RuleError, ValidationRule, invalid};

use crate::cms;
use crate::features;
use crate::models::{Concept, Exploration};

/// Saved state larger than this is refused. Pages store a handful of controls, not data.
const MAX_STATE_BYTES: usize = 8 * 1024;
const ID_LENGTH: usize = 10;

#[laravel::input]
#[validate(anyone)]
pub struct NewExploration {
    #[validate(required, max_length(100), exists(Concept::slug))]
    pub concept_slug: String,
    #[validate(required, JsonObject)]
    pub state: serde_json::Value,
    #[validate(required)]
    pub seed: u32,
}

pub async fn store(Valid(input): Valid<NewExploration>) -> laravel::Result<Redirect> {
    if serde_json::to_string(&input.state)?.len() > MAX_STATE_BYTES {
        invalid!(state => format!("The state must be at most {MAX_STATE_BYTES} bytes."));
    }

    let concept = Concept::query()
        .filter(Concept::slug.eq(&input.concept_slug))
        .first_or_fail()
        .await?;
    laravel::abort_if(!features::is_topic_enabled(&concept.slug).await?, 404)?;
    let exploration = create_with_unique_id(&concept, input.state, input.seed).await?;

    Ok(redirect!(show, &exploration))
}

pub async fn show(exploration: Exploration) -> laravel::Result<Page> {
    let concept = Concept::find_or_fail(exploration.concept_id).await?;
    laravel::abort_if(!features::is_topic_enabled(&concept.slug).await?, 404)?;
    let content = cms::load_concept_content(concept.id, false).await?;
    // A saved exploration repeats its concept page, so search engines index the concept instead.
    if let Some(first) = concept.simulations.first() {
        head::merge(cms::simulation_head(&concept, first, &content).robots([Robots::NoIndex, Robots::Follow]));
    }

    Ok(inertia::render(
        concept.component.clone(),
        props! { concept, exploration, content, previewingDraft => false },
    ))
}

// Ten base-62 characters give about 8 × 10¹⁷ ids, so a collision is rare. Retry it anyway...
async fn create_with_unique_id(concept: &Concept, state: serde_json::Value, seed: u32) -> laravel::Result<Exploration> {
    let mut attempts = 0;

    loop {
        let result = create!(Exploration {
            id: str::random(ID_LENGTH),
            concept_id: concept.id,
            state: state.clone(),
            seed: i64::from(seed),
        })
        .await;

        match result {
            Err(error) if db::is_unique_violation(&error) && attempts < 3 => attempts += 1,
            result => return result,
        }
    }
}

/// Accepts a JSON object, the shape every page's saved state takes.
pub struct JsonObject;

impl ValidationRule for JsonObject {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value {
            Some(InputValue::Object(_)) | None => Ok(()),
            Some(_) => Err(field.reject("The :attribute must be an object.")),
        }
    }
}
