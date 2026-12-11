use laravel::head::schema::Thing;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::url;

use crate::seo;

/// `/about`: what the site is, who made it, and the AI statement.
pub async fn show() -> Page {
    head::merge(
        Head::new()
            .title("About")
            .description("About gauss.fyi, who made it, and how it was built with AI assistance.")
            .canonical_url("/about")
            .meta("og:url", url::to("/about"))
            .schema(
                Thing::new("AboutPage")
                    .set("name", "About gauss.fyi")
                    .set("url", url::to("/about"))
                    .set("about", seo::website())
                    .set("author", seo::author()),
            ),
    );

    inertia::render("About", props! {})
}
