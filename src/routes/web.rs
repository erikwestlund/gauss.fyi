use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::{about, concept_simulations, concepts, explorations, og_cards, robots, sitemap, tags};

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

    route.fallback(async || laravel::abort(404));
}
