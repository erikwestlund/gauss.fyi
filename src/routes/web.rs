use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::{concepts, explorations, hello};

pub fn routes(route: &mut Router) {
    route.get("/", concepts::index);
    route.get("/concepts/{concept}", concepts::show);

    route
        .post("/explorations", explorations::store)
        .middleware(Throttle::per_minute(20).bucket("explorations"));
    route.get("/e/{exploration}", explorations::show);

    route.get("/hello", hello::show);

    route.fallback(async || laravel::abort(404));
}
