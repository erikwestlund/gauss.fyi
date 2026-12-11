use laravel::head::schema::{Thing, WebSite};
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::url;

use crate::cms;
use crate::features;
use crate::http::middleware::is_editor_session;
use crate::models::{Concept, Section, summarize_tags};
use crate::seo;

/// A home page section with its visible questions, in order.
#[derive(serde::Serialize)]
pub struct SectionGroup {
    pub slug: String,
    pub title: String,
    pub concepts: Vec<Concept>,
}

/// Groups questions under their sections in section order, dropping empty
/// sections. Questions without a section come last, under "More questions".
fn group_by_section(sections: Vec<Section>, concepts: &[Concept]) -> Vec<SectionGroup> {
    let mut groups: Vec<SectionGroup> = sections
        .into_iter()
        .map(|section| SectionGroup {
            concepts: concepts
                .iter()
                .filter(|concept| concept.section_id == Some(section.id))
                .cloned()
                .collect(),
            slug: section.slug,
            title: section.title,
        })
        .collect();
    let placed: Vec<i64> = concepts
        .iter()
        .filter(|concept| {
            groups
                .iter()
                .any(|group| group.concepts.iter().any(|c| c.id == concept.id))
        })
        .map(|concept| concept.id)
        .collect();
    let rest: Vec<Concept> = concepts
        .iter()
        .filter(|concept| !placed.contains(&concept.id))
        .cloned()
        .collect();
    if !rest.is_empty() {
        groups.push(SectionGroup {
            slug: "more".to_string(),
            title: "More questions".to_string(),
            concepts: rest,
        });
    }
    groups.retain(|group| !group.concepts.is_empty());

    groups
}

#[laravel::query]
pub struct DraftQuery {
    pub draft: Option<String>,
}

pub async fn index() -> laravel::Result<Page> {
    let concepts = features::visible_concepts().await?;
    let tags = summarize_tags(&concepts);
    let sections = group_by_section(
        Section::query().order_by(Section::position.asc()).get().await?,
        &concepts,
    );
    head::merge(
        Head::new()
            .canonical_url("/")
            .meta("og:url", url::to("/"))
            .schema(
                WebSite::new()
                    .name(seo::SITE_NAME)
                    .url(url::to("/"))
                    .set("description", seo::SITE_DESCRIPTION)
                    .set("inLanguage", "en")
                    .set("author", seo::author()),
            )
            .schema(
                Thing::new("ItemList").set(
                    "itemListElement",
                    concepts
                        .iter()
                        .filter_map(|concept| concept.simulations.first().map(|first| (concept, first)))
                        .enumerate()
                        .map(|(index, (concept, first))| {
                            Thing::new("ListItem")
                                .set("position", index + 1)
                                .set("name", &concept.title)
                                .set("url", url::to(&format!("/concepts/{}/{first}", concept.slug)))
                        })
                        .collect::<Vec<_>>(),
                ),
            ),
    );

    Ok(inertia::render("Concepts/Index", props! { concepts, sections, tags }))
}

// The page settles on its first simulation's URL, so that URL is canonical.
pub async fn show(concept: Concept, session: Session, Query(query): Query<DraftQuery>) -> laravel::Result<Page> {
    let previewing_draft = is_editor_session(&session) && query.draft.as_deref() == Some("1");
    laravel::abort_if(
        !previewing_draft && !features::is_topic_enabled(&concept.slug).await?,
        404,
    )?;

    let content = cms::load_concept_content(concept.id, previewing_draft).await?;
    if let Some(first) = concept.simulations.first() {
        head::merge(cms::simulation_head(&concept, first, &content));
    }

    Ok(inertia::render(
        concept.component.clone(),
        props! {
            concept,
            simulation => None::<()>,
            exploration => None::<()>,
            content,
            previewingDraft => previewing_draft,
        },
    ))
}
