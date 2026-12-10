use std::collections::BTreeMap;

use laravel::db::Json;
use laravel::head::schema::{Breadcrumbs, Thing};
use laravel::head::{Head, OgImage, OgType};
use laravel::model::model;
use laravel::time::Timestamp;
use laravel::url;
use serde::Serialize;

/// A page in the catalog. Rows are added by migrations, one per concept.
#[model(route_key = "slug")]
pub struct Concept {
    pub id: i64,
    pub slug: String,
    pub title: String,
    pub summary: String,
    pub position: i32,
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
    /// Search and sharing metadata for the concept page, or one of its simulations.
    pub fn head(&self, simulation: Option<&str>) -> Head {
        let path = match simulation {
            Some(simulation) => format!("/concepts/{}/{simulation}", self.slug),
            None => format!("/concepts/{}", self.slug),
        };
        let title = match simulation {
            Some(simulation) => format!("{}: {}", label(simulation), self.title),
            None => self.title.clone(),
        };
        let image = match simulation {
            Some(simulation) => format!("/og/{}/{simulation}.png", self.slug),
            None => format!("/og/{}.png", self.slug),
        };

        Head::new()
            .title(&title)
            .description(&self.summary)
            .canonical_url(&path)
            .og_type(OgType::Article)
            .og_image(OgImage::new(&image).alt(&title).size(1200, 630))
            .schema(
                Thing::new("LearningResource")
                    .set("name", &title)
                    .set("description", &self.summary)
                    .set("url", url::to(&path))
                    .set("image", url::to(&image))
                    .set("learningResourceType", "Interactive simulation")
                    .set("inLanguage", "en")
                    .set("isAccessibleForFree", true),
            )
            .schema(
                Breadcrumbs::new()
                    .item("Topics", url::to("/"))
                    .item(&self.title, url::to(&format!("/concepts/{}", self.slug))),
            )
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
