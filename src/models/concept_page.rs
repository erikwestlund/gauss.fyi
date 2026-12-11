use laravel::model::{BelongsTo, HasMany, model};
use laravel::time::Timestamp;

use crate::models::{Concept, ContentBlock, ContentRevision};

/// One editable page: a simulation inside a concept series, or a site page
/// such as About, which belongs to no concept.
#[model]
pub struct ConceptPage {
    pub id: i64,
    pub concept_id: Option<i64>,
    pub slug: String,
    #[default]
    pub position: i32,
    pub label: String,
    pub title: Option<String>,
    pub summary: Option<String>,
    pub draft_title: Option<String>,
    pub draft_summary: Option<String>,
    #[default]
    pub has_draft: bool,
    pub published_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub concept: BelongsTo<Option<Concept>>,
    #[has_many]
    pub blocks: HasMany<ContentBlock>,
    #[has_many]
    pub revisions: HasMany<ContentRevision>,
}
