use laravel::head::schema::Thing;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::url;

use crate::cms;
use crate::http::handlers::concepts::DraftQuery;
use crate::http::middleware::is_editor_session;
use crate::seo;

/// `/about`: what the site is, who made it, and the AI statement, edited in the CMS.
pub async fn show(session: Session, Query(query): Query<DraftQuery>) -> laravel::Result<Page> {
    let previewing_draft = is_editor_session(&session) && query.draft.as_deref() == Some("1");
    let page = cms::load_site_page("about", previewing_draft).await?.or_abort(404)?;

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

    Ok(inertia::render(
        "About",
        props! { page, previewingDraft => previewing_draft },
    ))
}
