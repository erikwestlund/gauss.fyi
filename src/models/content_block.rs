use laravel::db::Json;
use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;

use crate::models::ConceptPage;

/// One editable text block (typically a walkthrough step) on a concept page.
#[model]
pub struct ContentBlock {
    pub id: i64,
    pub concept_page_id: i64,
    pub block_key: String,
    #[default]
    pub position: i32,
    pub label: String,
    pub title: String,
    pub body: String,
    pub draft_label: Option<String>,
    pub draft_title: Option<String>,
    pub draft_body: Option<String>,
    #[default]
    pub slots: Json<Vec<String>>,
    #[default]
    pub has_draft: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub concept_page: BelongsTo<ConceptPage>,
}

impl ContentBlock {
    /// Returns the draft text when `include_draft` is true and a draft exists; otherwise published.
    pub fn effective_label(&self, include_draft: bool) -> &str {
        if include_draft {
            self.draft_label.as_deref().unwrap_or(&self.label)
        } else {
            &self.label
        }
    }

    pub fn effective_title(&self, include_draft: bool) -> &str {
        if include_draft {
            self.draft_title.as_deref().unwrap_or(&self.title)
        } else {
            &self.title
        }
    }

    pub fn effective_body(&self, include_draft: bool) -> &str {
        if include_draft {
            self.draft_body.as_deref().unwrap_or(&self.body)
        } else {
            &self.body
        }
    }
}
