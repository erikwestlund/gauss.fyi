use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::{
    about, admin_auth, admin_pages, concept_simulations, concepts, explorations, og_cards, robots, sitemap, tags,
};
use crate::http::middleware::require_cms_session;

pub fn routes(route: &mut Router) {
    route.get("/", concepts::index);
    route.get("/about", about::show);
    route.get("/tags", tags::index);
    route.get("/tags/{tag}", tags::show);
    route.get("/sitemap.xml", sitemap::show);
    route.get("/robots.txt", robots::show);
    route.get("/og-cards", og_cards::index);
    route.get("/og-cards/{concept}/{simulation}", og_cards::show);
    route.get("/concepts/{concept}", concepts::show);
    route.get("/concepts/{concept}/{simulation}", concept_simulations::show);

    route
        .post("/explorations", explorations::store)
        .middleware(Throttle::per_minute(20).bucket("explorations"));
    route.get("/e/{exploration}", explorations::show);

    route.get("/admin/login", admin_auth::create);
    route
        .post("/admin/login", admin_auth::store)
        .middleware(Throttle::per_minute(10).bucket("admin-login"));
    route.post("/admin/logout", admin_auth::destroy);

    route.prefix("/admin").middleware(require_cms_session).group(|route| {
        route.get("/", admin_pages::index);
        route.put("/concepts/{concept}", admin_pages::update_series);
        route.post("/concepts/{concept}/visibility", admin_pages::toggle_visibility);
        route.get("/concepts/{concept}/{page}", admin_pages::edit);
        route.put("/concepts/{concept}/{page}", admin_pages::update);
        route.post("/concepts/{concept}/{page}/publish", admin_pages::publish);
        route.post("/concepts/{concept}/{page}/discard", admin_pages::discard);
        route.post(
            "/concepts/{concept}/{page}/revisions/{revision}/restore",
            admin_pages::restore,
        );
    });

    route.fallback(async || laravel::abort(404));
}
