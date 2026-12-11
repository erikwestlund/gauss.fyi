use std::collections::BTreeMap;

use laravel::db::Json;
use laravel::head::schema::{Breadcrumbs, Thing};
use laravel::head::{Head, OgImage, OgType};
use laravel::model::model;
use laravel::time::Timestamp;
use laravel::url;
use serde::Serialize;

use crate::seo;

/// A page in the catalog. Rows are added by migrations, one per concept.
#[model(route_key = "slug")]
pub struct Concept {
    pub id: i64,
    pub slug: String,
    pub title: String,
    pub summary: String,
    pub position: i32,
    /// The home page section the question is listed under.
    pub section_id: Option<i64>,
    /// Slugs of the concepts a reader should see first.
    #[default]
    pub prerequisites: Json<Vec<String>>,
    /// Slugs of the page's simulations, in order. Each has its own URL,
    /// `/concepts/{concept}/{simulation}`, and the first is the default.
    #[default]
    pub simulations: Json<Vec<String>>,
    /// Topic tags as kebab-case slugs, such as `regression` or `interaction-effects`.
    #[default]
    pub tags: Json<Vec<String>>,
    /// The Inertia page that renders this concept, such as `Concepts/AdditiveProcesses`.
    pub component: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl Concept {
    /// Search and sharing metadata for one of the concept's simulations. A sub-page's
    /// published heading and intro overrides, when set, replace the generated title and
    /// the series summary.
    pub fn head(&self, simulation: &str, heading: Option<&str>, intro: Option<&str>) -> Head {
        let path = format!("/concepts/{}/{simulation}", self.slug);
        let title = heading.map_or_else(|| format!("{}: {}", label(simulation), self.title), str::to_string);
        let description = intro.unwrap_or(&self.summary);
        let image = format!("/og/{}/{simulation}.png", self.slug);

        let mut breadcrumbs = Breadcrumbs::new().item("Questions", url::to("/"));
        if let Some(first) = self.simulations.first() {
            breadcrumbs = breadcrumbs.item(&self.title, url::to(&format!("/concepts/{}/{first}", self.slug)));
        }
        if self.simulations.len() > 1 {
            breadcrumbs = breadcrumbs.item(label(simulation), url::to(&path));
        }

        let mut resource = Thing::new("LearningResource")
            .set("name", &title)
            .set("description", description)
            .set("url", url::to(&path))
            .set("image", url::to(&image))
            .set("learningResourceType", "Interactive simulation")
            .set("educationalLevel", "Introductory")
            .set("inLanguage", "en")
            .set("isAccessibleForFree", true)
            .set("author", seo::author())
            .set("isPartOf", seo::website())
            .set("dateModified", self.updated_at.to_string());
        if !self.tags.is_empty() {
            let keywords: Vec<String> = self.tags.iter().map(|tag| label(tag)).collect();
            resource = resource.set("keywords", keywords.join(", "));
        }

        Head::new()
            .title(&title)
            .description(description)
            .canonical_url(&path)
            .meta("og:url", url::to(&path))
            .og_type(OgType::Article)
            .og_image(OgImage::new(&image).alt(&title).size(1200, 630))
            .schema(resource)
            .schema(breadcrumbs)
    }
}

/// A simulation or tag slug as a label: `interaction-effects` is "Interaction effects".
pub fn label(slug: &str) -> String {
    let mut chars = slug.chars();
    chars
        .next()
        .map(|first| first.to_uppercase().chain(chars).collect::<String>().replace('-', " "))
        .unwrap_or_default()
}

/// A tag in the topic catalog, with the count of visible concepts carrying it.
#[derive(Clone, Debug, Serialize)]
pub struct TagSummary {
    pub slug: String,
    pub label: String,
    pub count: usize,
}

/// Aggregates visible concepts' tags, ordered by count descending then label ascending.
pub fn summarize_tags(concepts: &[Concept]) -> Vec<TagSummary> {
    let mut counts: BTreeMap<&str, usize> = BTreeMap::new();

    for concept in concepts {
        for tag in concept.tags.iter() {
            *counts.entry(tag.as_str()).or_insert(0) += 1;
        }
    }

    let mut summaries: Vec<TagSummary> = counts
        .into_iter()
        .map(|(slug, count)| TagSummary {
            slug: slug.to_string(),
            label: label(slug),
            count,
        })
        .collect();

    summaries.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.label.cmp(&b.label)));
    summaries
}
