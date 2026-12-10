use laravel::db::Json;
use laravel::model::model;
use laravel::time::Timestamp;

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
