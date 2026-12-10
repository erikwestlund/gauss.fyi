use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::{concept_simulations, concepts, explorations};

pub fn routes(route: &mut Router) {
    route.get("/", concepts::index);
    route.get("/concepts/{concept}", concepts::show);
    route.get("/concepts/{concept}/{simulation}", concept_simulations::show);

    route
        .post("/explorations", explorations::store)
        .middleware(Throttle::per_minute(20).bucket("explorations"));
    route.get("/e/{exploration}", explorations::show);

    route.fallback(async || laravel::abort(404));
}
