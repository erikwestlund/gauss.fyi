use laravel::prelude::*;
use laravel::url;

use crate::features;
use crate::models::{ConceptPage, summarize_tags};

/// `/sitemap.xml`: the home page, the about page, tags, and every visible simulation.
/// A concept's bare URL is left out because its canonical URL is its first simulation's.
/// A simulation's `lastmod` is the later of its concept's update and its text's last publish.
pub async fn show() -> laravel::Result<Response> {
    let concepts = features::visible_concepts().await?;
    let tags = summarize_tags(&concepts);
    let pages = ConceptPage::query().get().await?;

    let mut urls = vec![
        entry(&url::to("/"), None),
        entry(&url::to("/about"), None),
        entry(&url::to("/tags"), None),
    ];
    for concept in &concepts {
        for simulation in concept.simulations.iter() {
            let published = pages
                .iter()
                .find(|page| page.concept_id == Some(concept.id) && &page.slug == simulation)
                .and_then(|page| page.published_at);
            let modified = published.map_or(concept.updated_at, |published| published.max(concept.updated_at));
            let location = url::to(&format!("/concepts/{}/{simulation}", concept.slug));
            urls.push(entry(&location, Some(&modified.to_string())));
        }
    }
    for tag in &tags {
        let location = url::to(&format!("/tags/{}", tag.slug));
        urls.push(entry(&location, None));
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
