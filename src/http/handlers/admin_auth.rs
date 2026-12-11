use laravel::config::Section;
use laravel::head::{self, Head, Robots};
use laravel::inertia::{self, props};
use laravel::prelude::*;

use crate::config::cms::Cms;
use crate::http::middleware::{CMS_SESSION_KEY, is_editor_session};

#[laravel::input]
#[validate(anyone)]
pub struct AdminLoginInput {
    #[validate(required)]
    pub token: String,
}

/// Shows the token login screen for `/admin`.
pub async fn create(cms: Section<Cms>, session: Session) -> Response {
    if is_editor_session(&session) {
        return Redirect::to("/admin").into_response();
    }

    head::merge(
        Head::new()
            .title("Admin sign in")
            .robots([Robots::NoIndex, Robots::NoFollow]),
    );

    inertia::render(
        "Admin/Login",
        props! {
            configured => cms.token().is_some(),
        },
    )
    .into_response()
}

/// Verifies `CMS_ADMIN_TOKEN` and starts an authenticated editor session.
pub async fn store(
    cms: Section<Cms>,
    session: Session,
    Valid(input): Valid<AdminLoginInput>,
) -> laravel::Result<Redirect> {
    if !cms.verify_token(&input.token) {
        let message = if cms.token().is_none() {
            "CMS_ADMIN_TOKEN is not configured on this server."
        } else {
            "That token does not match."
        };
        return Ok(Redirect::to("/admin/login").with("error", message));
    }

    session.regenerate()?;
    session.put(CMS_SESSION_KEY, true);

    Ok(Redirect::to("/admin").with("status", "Signed in to editor."))
}

/// Ends the editor session.
pub async fn destroy(session: Session) -> laravel::Result<Redirect> {
    session.invalidate()?;
    Ok(Redirect::to("/admin/login").with("status", "Signed out."))
}
