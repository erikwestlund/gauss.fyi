use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};

/// `/about`: what the site is, who made it, and the AI statement.
pub async fn show() -> Page {
    head::merge(
        Head::new()
            .title("About")
            .description("About gauss.fyi, who made it, and how it was built with AI assistance.")
            .canonical_url("/about"),
    );

    inertia::render("About", props! {})
}
