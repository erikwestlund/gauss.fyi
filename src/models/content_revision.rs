use laravel::db;
use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::ConceptPage;

/// Full point-in-time snapshot of a page and its blocks stored inside a revision.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct RevisionSnapshot {
    pub concept_title: String,
    pub concept_summary: String,
    pub concept_tags: Vec<String>,
    pub page_title: Option<String>,
    pub page_summary: Option<String>,
    pub blocks: Vec<RevisionBlock>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct RevisionBlock {
    pub block_key: String,
    pub position: i32,
    pub label: String,
    pub title: String,
    pub body: String,
}

/// Append-only history entry recorded whenever a page's prose is drafted, published, discarded, or restored.
#[model]
pub struct ContentRevision {
    pub id: i64,
    pub concept_page_id: i64,
    pub action: String,
    pub source: String,
    pub note: Option<String>,
    pub snapshot: RevisionSnapshot,
    pub created_at: Timestamp,

    #[belongs_to]
    pub concept_page: BelongsTo<ConceptPage>,
}
