use laravel::prelude::*;
use laravel::url;

/// `/robots.txt`: production invites crawlers, keeps them out of the editor, and points
/// them at the sitemap. Every other environment, such as staging, asks them to stay out.
pub async fn show() -> Response {
    let body = if laravel::config().app.env.is_production() {
        format!(
            "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /mcp\n\nSitemap: {}\n",
            url::to("/sitemap.xml")
        )
    } else {
        "User-agent: *\nDisallow: /\n".to_owned()
    };

    body.with_header("content-type", "text/plain; charset=utf-8")
}
