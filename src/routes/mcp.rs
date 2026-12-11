use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::mcp;
use crate::http::middleware::require_mcp_token;

pub fn routes(route: &mut Router) {
    route
        .middleware(Throttle::per_minute(120).bucket("mcp"))
        .middleware(require_mcp_token)
        .group(|route| {
            route.post("/mcp", mcp::handle);
        });
}
