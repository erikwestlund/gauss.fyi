use laravel::model::model;
use laravel::time::Timestamp;

/// A group of questions on the home page, such as "Statistical fundamentals".
#[model]
pub struct Section {
    pub id: i64,
    pub slug: String,
    pub title: String,
    pub position: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
