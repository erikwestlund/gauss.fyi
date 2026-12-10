use laravel::db::Json;
use laravel::head::schema::{Breadcrumbs, Thing};
use laravel::head::{Head, OgImage, OgType};
use laravel::model::model;
use laravel::time::Timestamp;
use laravel::url;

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

/// A simulation's slug as a label: `genetics` is "Genetics".
pub fn label(simulation: &str) -> String {
    let mut chars = simulation.chars();
    chars
        .next()
        .map(|first| first.to_uppercase().chain(chars).collect::<String>().replace('-', " "))
        .unwrap_or_default()
}
