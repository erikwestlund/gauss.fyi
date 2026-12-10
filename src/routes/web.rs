use laravel::prelude::*;

use crate::http::handlers::{hello, welcome};

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);
    route.get("/hello", hello::show);

    route.fallback(async || laravel::abort(404));
}
