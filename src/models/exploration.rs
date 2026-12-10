use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;

use crate::models::Concept;

/// A saved state of a concept page, shared as `/e/{id}`.
#[model]
pub struct Exploration {
    /// A short random id, which is also the share URL's key.
    pub id: String,
    pub concept_id: i64,
    /// The page's own state. The page validates it when restoring.
    pub state: serde_json::Value,
    pub seed: i64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub concept: BelongsTo<Concept>,
}
