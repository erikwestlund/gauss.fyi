use laravel::prelude::*;
use laravel::url;

use crate::models::Concept;

/// `/sitemap.xml`: the home page, the about page, and every simulation. A concept's bare URL is left out,
/// because its canonical URL is its first simulation's.
pub async fn show() -> laravel::Result<Response> {
    let concepts = Concept::query().order_by(Concept::position.asc()).get().await?;

    let mut urls = vec![entry(&url::to("/"), None), entry(&url::to("/about"), None)];
    for concept in &concepts {
        let modified = Some(concept.updated_at.to_string());
        for simulation in concept.simulations.iter() {
            let location = url::to(&format!("/concepts/{}/{simulation}", concept.slug));
            urls.push(entry(&location, modified.as_deref()));
        }
    }

    let xml = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n{}</urlset>\n",
        urls.concat()
    );

    Ok(xml.with_header("content-type", "application/xml; charset=utf-8"))
}

fn entry(location: &str, modified: Option<&str>) -> String {
    let modified = modified
        .map(|date| format!("<lastmod>{}</lastmod>", &date[..10.min(date.len())]))
        .unwrap_or_default();

    format!("  <url><loc>{location}</loc>{modified}</url>\n")
}
