use std::collections::{BTreeMap, BTreeSet};

use laravel::db::{self, Json};
use laravel::head::Head;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde::{Deserialize, Serialize};

use crate::features;
use crate::models::{Concept, ConceptPage, ContentBlock, ContentRevision, RevisionBlock, RevisionSnapshot};

/// Resolved text for one block, passed to public concept pages via Inertia props.
#[derive(Clone, Debug, Serialize)]
pub struct ResolvedBlock {
    pub label: String,
    pub title: String,
    pub body: String,
}

/// Resolved text for one sub-page (simulation) of a concept.
#[derive(Clone, Debug, Serialize)]
pub struct ResolvedPage {
    pub title: Option<String>,
    pub summary: Option<String>,
    pub has_draft: bool,
    pub blocks: BTreeMap<String, ResolvedBlock>,
}

/// All sub-pages for a concept, keyed by simulation slug (e.g. `"genetics"`).
pub type ConceptContent = BTreeMap<String, ResolvedPage>;

/// Incoming edit for one block on a page. Text fields are optional because the request
/// middleware turns a cleared field into `null`; `save_page` reports a blank label or
/// title, and a blank body falls back to the page's own text.
#[laravel::input]
#[derive(Clone, Debug, Serialize)]
pub struct BlockInput {
    pub block_key: String,
    #[serde(default)]
    pub position: Option<i32>,
    #[serde(default)]
    pub label: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub body: Option<String>,
    #[serde(default)]
    pub slots: Option<Vec<String>>,
}

impl BlockInput {
    fn label(&self) -> &str {
        self.label.as_deref().unwrap_or_default().trim()
    }

    fn title(&self) -> &str {
        self.title.as_deref().unwrap_or_default().trim()
    }

    fn body(&self) -> String {
        self.body
            .as_deref()
            .unwrap_or_default()
            .replace("\r\n", "\n")
            .trim()
            .to_string()
    }
}

/// Incoming edit payload for an entire page (all its blocks + optional page metadata).
#[derive(Clone, Debug, Deserialize)]
pub struct PageUpdateInput {
    /// The page heading override. `None` leaves it unchanged; an empty string clears it.
    #[serde(default)]
    pub page_title: Option<String>,
    /// The page intro override. `None` leaves it unchanged; an empty string clears it.
    #[serde(default)]
    pub page_summary: Option<String>,
    #[serde(default)]
    pub blocks: Vec<BlockInput>,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub publish: bool,
}

/// Incoming edit payload for series-level metadata (`concepts` row).
#[derive(Clone, Debug, Deserialize)]
pub struct SeriesUpdateInput {
    pub title: String,
    pub summary: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

/// The series slug that addresses site pages, such as `site/about`, which belong to no concept.
pub const SITE: &str = "site";

/// One full page bundle for the single-page editor and MCP `get_page`.
#[derive(Clone, Debug, Serialize)]
pub struct EditablePage {
    /// `None` for a site page.
    pub concept: Option<Concept>,
    pub visible_in_production: bool,
    pub page: ConceptPage,
    pub blocks: Vec<ContentBlock>,
    pub revisions: Vec<ContentRevision>,
}

/// Summary of a series and its sub-pages for `/admin` and MCP `list_series`.
#[derive(Clone, Debug, Serialize)]
pub struct SeriesOverview {
    pub concept: Concept,
    pub visible_in_production: bool,
    pub pages: Vec<PageOverview>,
}

#[derive(Clone, Debug, Serialize)]
pub struct PageOverview {
    pub id: i64,
    pub slug: String,
    pub label: String,
    pub position: i32,
    pub has_draft: bool,
    pub block_count: usize,
    pub published_at: Option<laravel::time::Timestamp>,
    pub updated_at: laravel::time::Timestamp,
}

/// One search hit returned by `search_prose`.
#[derive(Clone, Debug, Serialize)]
pub struct SearchHit {
    pub concept_slug: String,
    pub concept_title: String,
    pub page_slug: Option<String>,
    pub block_key: Option<String>,
    pub field: String,
    pub is_draft: bool,
    pub snippet: String,
}

/// Error returned when a block references unknown `{{slot}}` names or invalid input.
#[derive(Debug)]
pub enum CmsError {
    Validation(String),
    Framework(laravel::Error),
}

impl From<laravel::Error> for CmsError {
    fn from(error: laravel::Error) -> Self {
        Self::Framework(error)
    }
}

pub type CmsResult<T> = Result<T, CmsError>;

/// Extracts every `{{slotName}}` placeholder from text.
pub fn extract_slots(text: &str) -> Vec<String> {
    let mut found = Vec::new();
    let mut rest = text;

    while let Some(start) = rest.find("{{") {
        let after = &rest[start + 2..];
        let Some(end) = after.find("}}") else {
            break;
        };
        let name = after[..end].trim();
        if !name.is_empty() && !name.contains('{') && !name.contains('\n') {
            found.push(name.to_string());
        }
        rest = &after[end + 2..];
    }

    found
}

/// Validates that any `{{slot}}` tokens in `title` and `body` exist in `allowed` when `allowed` is non-empty.
pub fn validate_block_slots(block_key: &str, title: &str, body: &str, allowed: &[String]) -> Result<(), String> {
    if allowed.is_empty() {
        return Ok(());
    }

    let allowed_set: BTreeSet<&str> = allowed.iter().map(String::as_str).collect();
    let mut unknown: Vec<String> = Vec::new();

    for slot in extract_slots(title).into_iter().chain(extract_slots(body)) {
        if !allowed_set.contains(slot.as_str()) && !unknown.contains(&slot) {
            unknown.push(slot);
        }
    }

    if unknown.is_empty() {
        Ok(())
    } else {
        Err(format!(
            "Block `{block_key}` references unknown slot(s): {}. Allowed slots: {}",
            unknown.join(", "),
            allowed.join(", ")
        ))
    }
}

/// Loads all sub-pages and resolved blocks for a concept, for rendering on public pages (or draft previews).
pub async fn load_concept_content(concept_id: i64, include_draft: bool) -> laravel::Result<ConceptContent> {
    let pages = ConceptPage::query()
        .filter(ConceptPage::concept_id.eq(concept_id))
        .order_by(ConceptPage::position.asc())
        .get()
        .await?;

    let mut content = BTreeMap::new();

    for page in pages {
        content.insert(page.slug.clone(), resolve_page(page, include_draft).await?);
    }

    Ok(content)
}

/// A site page, such as About, with its blocks in order: each block's title is a
/// section heading and its body the section's text.
#[derive(Clone, Debug, Serialize)]
pub struct SitePage {
    pub has_draft: bool,
    pub blocks: Vec<SiteBlock>,
}

#[derive(Clone, Debug, Serialize)]
pub struct SiteBlock {
    pub key: String,
    pub title: String,
    pub body: String,
}

/// Loads a site page, such as About, for rendering (or a draft preview).
pub async fn load_site_page(slug: &str, include_draft: bool) -> laravel::Result<Option<SitePage>> {
    let Some(page) = site_page(slug).await? else {
        return Ok(None);
    };
    let blocks = ContentBlock::query()
        .filter(ContentBlock::concept_page_id.eq(page.id))
        .order_by(ContentBlock::position.asc())
        .get()
        .await?;

    Ok(Some(SitePage {
        has_draft: page.has_draft,
        blocks: blocks
            .iter()
            .map(|block| SiteBlock {
                key: block.block_key.clone(),
                title: block.effective_title(include_draft).to_string(),
                body: block.effective_body(include_draft).to_string(),
            })
            .collect(),
    }))
}

async fn site_page(slug: &str) -> laravel::Result<Option<ConceptPage>> {
    ConceptPage::query()
        .filter(ConceptPage::concept_id.is_null() & ConceptPage::slug.eq(slug))
        .first()
        .await
}

async fn resolve_page(page: ConceptPage, include_draft: bool) -> laravel::Result<ResolvedPage> {
    let blocks = ContentBlock::query()
        .filter(ContentBlock::concept_page_id.eq(page.id))
        .order_by(ContentBlock::position.asc())
        .get()
        .await?;

    let mut block_map = BTreeMap::new();
    for block in blocks {
        block_map.insert(
            block.block_key.clone(),
            ResolvedBlock {
                label: block.effective_label(include_draft).to_string(),
                title: block.effective_title(include_draft).to_string(),
                body: block.effective_body(include_draft).to_string(),
            },
        );
    }

    let title = if include_draft {
        resolve_override(page.draft_title.as_deref(), page.title.as_deref())
    } else {
        page.title.clone()
    };
    let summary = if include_draft {
        resolve_override(page.draft_summary.as_deref(), page.summary.as_deref())
    } else {
        page.summary.clone()
    };

    Ok(ResolvedPage {
        title,
        summary,
        has_draft: page.has_draft,
        blocks: block_map,
    })
}

/// Search and sharing metadata for one simulation, with its sub-page heading and intro overrides.
pub fn simulation_head(concept: &Concept, simulation: &str, content: &ConceptContent) -> Head {
    let page = content.get(simulation);
    concept.head(
        simulation,
        page.and_then(|page| page.title.as_deref()),
        page.and_then(|page| page.summary.as_deref()),
    )
}

/// Lists every series and its sub-pages for `/admin` and MCP `list_series`.
pub async fn list_series() -> laravel::Result<Vec<SeriesOverview>> {
    let concepts = Concept::query().order_by(Concept::position.asc()).get().await?;
    let mut series = Vec::with_capacity(concepts.len());

    for concept in concepts {
        let visible_in_production = features::is_topic_enabled(&concept.slug).await?;
        let pages = ConceptPage::query()
            .filter(ConceptPage::concept_id.eq(concept.id))
            .order_by(ConceptPage::position.asc())
            .get()
            .await?;

        let mut page_overviews = Vec::with_capacity(pages.len());
        for page in pages {
            page_overviews.push(overview(page).await?);
        }

        series.push(SeriesOverview {
            concept,
            visible_in_production,
            pages: page_overviews,
        });
    }

    Ok(series)
}

/// Lists the site pages, such as About, for `/admin`.
pub async fn list_site_pages() -> laravel::Result<Vec<PageOverview>> {
    let pages = ConceptPage::query()
        .filter(ConceptPage::concept_id.is_null())
        .order_by(ConceptPage::position.asc())
        .get()
        .await?;

    let mut overviews = Vec::with_capacity(pages.len());
    for page in pages {
        overviews.push(overview(page).await?);
    }

    Ok(overviews)
}

async fn overview(page: ConceptPage) -> laravel::Result<PageOverview> {
    let block_count = ContentBlock::query()
        .filter(ContentBlock::concept_page_id.eq(page.id))
        .count()
        .await? as usize;

    Ok(PageOverview {
        id: page.id,
        slug: page.slug,
        label: page.label,
        position: page.position,
        has_draft: page.has_draft,
        block_count,
        published_at: page.published_at,
        updated_at: page.updated_at,
    })
}

/// Loads one full page with its concept, ordered blocks, and recent revision history.
/// Site pages are addressed with the series slug `SITE`, as in `site/about`.
pub async fn load_editable_page(concept_slug: &str, page_slug: &str) -> laravel::Result<Option<EditablePage>> {
    let (concept, page) = if concept_slug == SITE {
        (None, site_page(page_slug).await?)
    } else {
        let Some(concept) = Concept::query().filter(Concept::slug.eq(concept_slug)).first().await? else {
            return Ok(None);
        };
        let page = ConceptPage::query()
            .filter(ConceptPage::concept_id.eq(concept.id) & ConceptPage::slug.eq(page_slug))
            .first()
            .await?;
        (Some(concept), page)
    };
    let Some(page) = page else {
        return Ok(None);
    };

    let visible_in_production = match &concept {
        Some(concept) => features::is_topic_enabled(&concept.slug).await?,
        None => true,
    };
    let blocks = ContentBlock::query()
        .filter(ContentBlock::concept_page_id.eq(page.id))
        .order_by(ContentBlock::position.asc())
        .get()
        .await?;
    let revisions = ContentRevision::query()
        .filter(ContentRevision::concept_page_id.eq(page.id))
        .order_by(ContentRevision::id.desc())
        .limit(50)
        .get()
        .await?;

    Ok(Some(EditablePage {
        concept,
        visible_in_production,
        page,
        blocks,
        revisions,
    }))
}

/// Updates series-level metadata (title, summary, tags) on `concepts`.
pub async fn update_series(concept_slug: &str, input: SeriesUpdateInput) -> CmsResult<Option<Concept>> {
    let title = input.title.trim().to_string();
    let summary = input.summary.trim().to_string();
    if title.is_empty() {
        return Err(CmsError::Validation("Series title cannot be empty.".into()));
    }
    if summary.is_empty() {
        return Err(CmsError::Validation("Series summary cannot be empty.".into()));
    }

    let Some(mut concept) = Concept::query().filter(Concept::slug.eq(concept_slug)).first().await? else {
        return Ok(None);
    };

    let tags = normalize_tags(input.tags);
    update!(concept {
        title: title,
        summary: summary,
        tags: Json(tags),
    })
    .await?;

    Ok(Some(concept))
}

/// Saves edits to a page's metadata and text blocks, either as an unpublished draft or published live.
pub async fn save_page(
    concept_slug: &str,
    page_slug: &str,
    input: PageUpdateInput,
    source: &str,
) -> CmsResult<Option<EditablePage>> {
    let action = if input.publish { "publish" } else { "save_draft" };
    write_page(concept_slug, page_slug, input, source, action).await
}

async fn write_page(
    concept_slug: &str,
    page_slug: &str,
    input: PageUpdateInput,
    source: &str,
    action: &str,
) -> CmsResult<Option<EditablePage>> {
    let Some(editable) = load_editable_page(concept_slug, page_slug).await? else {
        return Ok(None);
    };

    let existing_by_key: BTreeMap<String, ContentBlock> = editable
        .blocks
        .iter()
        .cloned()
        .map(|block| (block.block_key.clone(), block))
        .collect();

    let mut seen_keys = BTreeSet::new();
    for block_input in &input.blocks {
        let key = block_input.block_key.trim();
        if key.is_empty() {
            return Err(CmsError::Validation("Block key cannot be empty.".into()));
        }
        if !seen_keys.insert(key) {
            return Err(CmsError::Validation(format!("Block `{key}` appears more than once.")));
        }
        if block_input.label().is_empty() {
            return Err(CmsError::Validation(format!("Block `{key}` label cannot be empty.")));
        }
        if block_input.title().is_empty() {
            return Err(CmsError::Validation(format!("Block `{key}` title cannot be empty.")));
        }

        let allowed_slots: &[String] = block_input
            .slots
            .as_deref()
            .or_else(|| existing_by_key.get(key).map(|existing| existing.slots.as_slice()))
            .unwrap_or(&[]);

        if let Err(message) = validate_block_slots(key, block_input.title(), &block_input.body(), allowed_slots) {
            return Err(CmsError::Validation(message));
        }
    }

    let page_id = editable.page.id;
    let next_position_base = editable.blocks.iter().map(|b| b.position).max().unwrap_or(-1) + 1;
    let requested_title = requested_override(input.page_title);
    let requested_summary = requested_override(input.page_summary);
    let note = normalize_optional(input.note);
    let publish = input.publish;
    let blocks = input.blocks;
    let page = editable.page;

    db::transaction(async |_| {
        let mut next_new_position = next_position_base;

        for block_input in blocks.iter().cloned() {
            let key = block_input.block_key.trim().to_string();
            let label = block_input.label().to_string();
            let title = block_input.title().to_string();
            let body = block_input.body();

            if let Some(mut existing) = existing_by_key.get(&key).cloned() {
                let position = block_input.position.unwrap_or(existing.position);
                let slots = block_input.slots.unwrap_or_else(|| existing.slots.0.clone());

                if publish {
                    update!(existing {
                        position: position,
                        label: label,
                        title: title,
                        body: body,
                        draft_label: None::<String>,
                        draft_title: None::<String>,
                        draft_body: None::<String>,
                        slots: Json(slots),
                        has_draft: false,
                    })
                    .await?;
                } else {
                    let differs = label != existing.label || title != existing.title || body != existing.body;
                    update!(existing {
                        position: position,
                        draft_label: differs.then_some(label),
                        draft_title: differs.then_some(title),
                        draft_body: differs.then_some(body),
                        slots: Json(slots),
                        has_draft: differs,
                    })
                    .await?;
                }
            } else {
                let position = block_input.position.unwrap_or_else(|| {
                    let pos = next_new_position;
                    next_new_position += 1;
                    pos
                });
                let slots = block_input.slots.unwrap_or_default();

                if publish {
                    create!(ContentBlock {
                        concept_page_id: page_id,
                        block_key: key,
                        position: position,
                        label: label,
                        title: title,
                        body: body,
                        draft_label: None::<String>,
                        draft_title: None::<String>,
                        draft_body: None::<String>,
                        slots: Json(slots),
                        has_draft: false,
                    })
                    .await?;
                } else {
                    create!(ContentBlock {
                        concept_page_id: page_id,
                        block_key: key,
                        position: position,
                        label: label.clone(),
                        title: title.clone(),
                        body: String::new(),
                        draft_label: Some(label),
                        draft_title: Some(title),
                        draft_body: Some(body),
                        slots: Json(slots),
                        has_draft: true,
                    })
                    .await?;
                }
            }
        }

        let updated_blocks = ContentBlock::query()
            .filter(ContentBlock::concept_page_id.eq(page_id))
            .order_by(ContentBlock::position.asc())
            .get()
            .await?;

        let mut page = page.clone();
        if publish {
            // Also promote any untouched blocks that still had pending drafts.
            for block in updated_blocks {
                promote_block_draft(block).await?;
            }

            let live_title = requested_title
                .clone()
                .unwrap_or_else(|| resolve_override(page.draft_title.as_deref(), page.title.as_deref()));
            let live_summary = requested_summary
                .clone()
                .unwrap_or_else(|| resolve_override(page.draft_summary.as_deref(), page.summary.as_deref()));

            update!(page {
                title: live_title,
                summary: live_summary,
                draft_title: None::<String>,
                draft_summary: None::<String>,
                has_draft: false,
                published_at: Some(laravel::now()),
            })
            .await?;
        } else {
            let draft_title =
                next_override_draft(requested_title.clone(), page.draft_title.clone(), page.title.as_ref());
            let draft_summary = next_override_draft(
                requested_summary.clone(),
                page.draft_summary.clone(),
                page.summary.as_ref(),
            );
            let has_draft =
                updated_blocks.iter().any(|block| block.has_draft) || draft_title.is_some() || draft_summary.is_some();

            update!(page {
                draft_title: draft_title,
                draft_summary: draft_summary,
                has_draft: has_draft,
            })
            .await?;
        }

        record_revision(page_id, action, source, note.clone(), !publish).await?;

        Ok(())
    })
    .await?;

    Ok(load_editable_page(concept_slug, page_slug).await?)
}

/// Promotes a page's pending draft fields to live published content.
pub async fn publish_page(
    concept_slug: &str,
    page_slug: &str,
    source: &str,
    note: Option<String>,
) -> laravel::Result<Option<EditablePage>> {
    let Some(editable) = load_editable_page(concept_slug, page_slug).await? else {
        return Ok(None);
    };

    let page_id = editable.page.id;
    let note = normalize_optional(note);

    db::transaction(async |_| {
        for block in editable.blocks.iter().cloned() {
            promote_block_draft(block).await?;
        }

        let mut page = editable.page.clone();
        let next_title = resolve_override(page.draft_title.as_deref(), page.title.as_deref());
        let next_summary = resolve_override(page.draft_summary.as_deref(), page.summary.as_deref());

        update!(page {
            title: next_title,
            summary: next_summary,
            draft_title: None::<String>,
            draft_summary: None::<String>,
            has_draft: false,
            published_at: Some(laravel::now()),
        })
        .await?;

        record_revision(page_id, "publish", source, note.clone(), false).await?;

        Ok(())
    })
    .await?;

    load_editable_page(concept_slug, page_slug).await
}

/// Discards unpublished draft edits on a page and all of its blocks.
pub async fn discard_draft(
    concept_slug: &str,
    page_slug: &str,
    source: &str,
    note: Option<String>,
) -> laravel::Result<Option<EditablePage>> {
    let Some(editable) = load_editable_page(concept_slug, page_slug).await? else {
        return Ok(None);
    };

    let page_id = editable.page.id;
    let note = normalize_optional(note);

    db::transaction(async |_| {
        for mut block in editable.blocks.iter().cloned() {
            if block.has_draft {
                update!(block {
                    draft_label: None::<String>,
                    draft_title: None::<String>,
                    draft_body: None::<String>,
                    has_draft: false,
                })
                .await?;
            }
        }

        let mut page = editable.page.clone();
        update!(page {
            draft_title: None::<String>,
            draft_summary: None::<String>,
            has_draft: false,
        })
        .await?;

        record_revision(page_id, "discard_draft", source, note.clone(), false).await?;

        Ok(())
    })
    .await?;

    load_editable_page(concept_slug, page_slug).await
}

/// Restores a previous revision's snapshot into draft (or straight to live when `publish` is true).
pub async fn restore_revision(
    concept_slug: &str,
    page_slug: &str,
    revision_id: i64,
    publish: bool,
    source: &str,
    note: Option<String>,
) -> CmsResult<Option<EditablePage>> {
    let Some(editable) = load_editable_page(concept_slug, page_slug).await? else {
        return Ok(None);
    };

    let Some(revision) = ContentRevision::query()
        .filter(ContentRevision::id.eq(revision_id) & ContentRevision::concept_page_id.eq(editable.page.id))
        .first()
        .await?
    else {
        return Ok(None);
    };

    let snapshot = revision.snapshot;
    let blocks = snapshot
        .blocks
        .into_iter()
        .map(|block| BlockInput {
            block_key: block.block_key,
            position: Some(block.position),
            label: Some(block.label),
            title: Some(block.title),
            body: Some(block.body),
            slots: None,
        })
        .collect();

    let restore_note = normalize_optional(note).or_else(|| Some(format!("Restored revision #{revision_id}")));

    // The snapshot is the page's whole state, so an override it lacks is cleared rather than kept.
    write_page(
        concept_slug,
        page_slug,
        PageUpdateInput {
            page_title: Some(snapshot.page_title.unwrap_or_default()),
            page_summary: Some(snapshot.page_summary.unwrap_or_default()),
            blocks,
            note: restore_note,
            publish,
        },
        source,
        "restore",
    )
    .await
}

/// Searches across series titles/summaries and all published + draft content blocks.
pub async fn search_prose(query: &str, limit: usize) -> laravel::Result<Vec<SearchHit>> {
    let needle = query.trim().to_lowercase();
    if needle.is_empty() {
        return Ok(Vec::new());
    }

    let limit = limit.clamp(1, 100);
    let mut hits = Vec::new();
    let concepts = Concept::query().order_by(Concept::position.asc()).get().await?;

    for concept in concepts {
        for (field, text) in [("title", &concept.title), ("summary", &concept.summary)] {
            if let Some(snippet) = snippet_for(text, &needle) {
                hits.push(SearchHit {
                    concept_slug: concept.slug.clone(),
                    concept_title: concept.title.clone(),
                    page_slug: None,
                    block_key: None,
                    field: field.to_string(),
                    is_draft: false,
                    snippet,
                });
                if hits.len() >= limit {
                    return Ok(hits);
                }
            }
        }

        let pages = ConceptPage::query()
            .filter(ConceptPage::concept_id.eq(concept.id))
            .order_by(ConceptPage::position.asc())
            .get()
            .await?;

        for page in pages {
            let blocks = ContentBlock::query()
                .filter(ContentBlock::concept_page_id.eq(page.id))
                .order_by(ContentBlock::position.asc())
                .get()
                .await?;

            for block in blocks {
                let candidates: [(&str, Option<&str>, bool); 6] = [
                    ("label", Some(&block.label), false),
                    ("title", Some(&block.title), false),
                    ("body", Some(&block.body), false),
                    ("label", block.draft_label.as_deref(), true),
                    ("title", block.draft_title.as_deref(), true),
                    ("body", block.draft_body.as_deref(), true),
                ];

                for (field, maybe_text, is_draft) in candidates {
                    let Some(text) = maybe_text else { continue };
                    if let Some(snippet) = snippet_for(text, &needle) {
                        hits.push(SearchHit {
                            concept_slug: concept.slug.clone(),
                            concept_title: concept.title.clone(),
                            page_slug: Some(page.slug.clone()),
                            block_key: Some(block.block_key.clone()),
                            field: field.to_string(),
                            is_draft,
                            snippet,
                        });
                        if hits.len() >= limit {
                            return Ok(hits);
                        }
                    }
                }
            }
        }
    }

    Ok(hits)
}

async fn record_revision(
    concept_page_id: i64,
    action: &str,
    source: &str,
    note: Option<String>,
    include_draft: bool,
) -> laravel::Result<ContentRevision> {
    let page = ConceptPage::find(concept_page_id).await?.or_abort(404)?;
    let concept = match page.concept_id {
        Some(id) => Some(Concept::find(id).await?.or_abort(404)?),
        None => None,
    };
    let blocks = ContentBlock::query()
        .filter(ContentBlock::concept_page_id.eq(page.id))
        .order_by(ContentBlock::position.asc())
        .get()
        .await?;

    let snapshot = RevisionSnapshot {
        concept_title: concept.as_ref().map(|c| c.title.clone()).unwrap_or_default(),
        concept_summary: concept.as_ref().map(|c| c.summary.clone()).unwrap_or_default(),
        concept_tags: concept.map(|c| c.tags.0).unwrap_or_default(),
        page_title: if include_draft {
            resolve_override(page.draft_title.as_deref(), page.title.as_deref())
        } else {
            page.title
        },
        page_summary: if include_draft {
            resolve_override(page.draft_summary.as_deref(), page.summary.as_deref())
        } else {
            page.summary
        },
        blocks: blocks
            .into_iter()
            .map(|block| RevisionBlock {
                block_key: block.block_key.clone(),
                position: block.position,
                label: block.effective_label(include_draft).to_string(),
                title: block.effective_title(include_draft).to_string(),
                body: block.effective_body(include_draft).to_string(),
            })
            .collect(),
    };

    create!(ContentRevision {
        concept_page_id: page.id,
        action: action.to_string(),
        source: source.to_string(),
        note: note,
        snapshot: snapshot,
    })
    .await
}

/// Copies a block's pending draft into its published fields.
async fn promote_block_draft(mut block: ContentBlock) -> laravel::Result<()> {
    if !block.has_draft {
        return Ok(());
    }

    let label = block.draft_label.clone().unwrap_or_else(|| block.label.clone());
    let title = block.draft_title.clone().unwrap_or_else(|| block.title.clone());
    let body = block.draft_body.clone().unwrap_or_else(|| block.body.clone());
    update!(block {
        label: label,
        title: title,
        body: body,
        draft_label: None::<String>,
        draft_title: None::<String>,
        draft_body: None::<String>,
        has_draft: false,
    })
    .await?;

    Ok(())
}

/// The value a page override field shows once its draft applies. A draft of `""` clears the published override.
fn resolve_override(draft: Option<&str>, published: Option<&str>) -> Option<String> {
    match draft {
        Some("") => None,
        Some(text) => Some(text.to_string()),
        None => published.map(str::to_string),
    }
}

/// Reads an override field from an edit request: `None` leaves it unchanged, `Some(None)` clears it.
fn requested_override(value: Option<String>) -> Option<Option<String>> {
    value.map(|text| normalize_optional(Some(text)))
}

/// The draft to store for an override field. It is `None` when the request matches what is published.
fn next_override_draft(
    requested: Option<Option<String>>,
    current_draft: Option<String>,
    published: Option<&String>,
) -> Option<String> {
    match requested {
        None => current_draft,
        Some(desired) if desired.as_ref() == published => None,
        Some(desired) => Some(desired.unwrap_or_default()),
    }
}

fn normalize_optional(value: Option<String>) -> Option<String> {
    value
        .map(|text| text.replace("\r\n", "\n").trim().to_string())
        .filter(|text| !text.is_empty())
}

fn normalize_tags(tags: Vec<String>) -> Vec<String> {
    let mut normalized = Vec::new();
    for raw in tags {
        let slug = raw
            .trim()
            .to_lowercase()
            .replace('_', "-")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join("-");
        if !slug.is_empty() && !normalized.contains(&slug) {
            normalized.push(slug);
        }
    }
    normalized
}

fn snippet_for(text: &str, lower_needle: &str) -> Option<String> {
    let lower = text.to_lowercase();
    let byte_index = lower.find(lower_needle)?;
    let start_char = text[..byte_index].chars().count().saturating_sub(45);
    let end_char = start_char + lower_needle.chars().count() + 110;
    let chars: Vec<char> = text.chars().collect();
    let slice: String = chars[start_char..end_char.min(chars.len())].iter().collect();
    let prefix = if start_char > 0 { "…" } else { "" };
    let suffix = if end_char < chars.len() { "…" } else { "" };
    Some(format!("{prefix}{}{suffix}", slice.replace('\n', " ")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_slot_placeholders_in_order() {
        let slots = extract_slots("Person {{person}} has {{ height }} and {{tallerAlleles}}.");
        assert_eq!(slots, vec!["person", "height", "tallerAlleles"]);
    }

    #[test]
    fn rejects_unknown_slots_when_allowed_list_is_declared() {
        let allowed = vec!["variants".to_string(), "perCopy".to_string()];
        assert!(validate_block_slots("step-2", "Title", "Simulating {{variants}} at {{perCopy}}.", &allowed).is_ok());

        let err = validate_block_slots("step-2", "Title", "Simulating {{typo}}.", &allowed).unwrap_err();
        assert!(err.contains("typo"));
        assert!(err.contains("variants"));
    }

    #[test]
    fn normalizes_and_deduplicates_tags() {
        let tags = normalize_tags(vec![
            " Regression ".into(),
            "interaction effects".into(),
            "regression".into(),
            " ".into(),
        ]);
        assert_eq!(tags, vec!["regression", "interaction-effects"]);
    }
}
