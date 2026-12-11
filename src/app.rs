use laravel::foundation::ApplicationBuilder;
use laravel::head::{Head, Media, OgImage, OgType, Robots, TwitterCard};
use laravel::{Application, inertia, model};

use crate::config::proxies::Proxies;
use crate::http::middleware::{HandleInertiaRequests, example_middleware};
use crate::models::User;
use crate::routes;

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .routes(routes::mcp::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_head(|head, config| {
            head.defaults(
                Head::new()
                    .title_template("%s · gauss.fyi")
                    .description("Interactive statistics simulations that run in the browser, built on real data.")
                    .canonical()
                    .og_type(OgType::Website)
                    .og_site_name(&config.app.name)
                    .og_image(OgImage::new("/og/home.png").alt("gauss.fyi").size(1200, 630))
                    .twitter_card(TwitterCard::SummaryLargeImage)
                    .theme_color_for(Media::Light, "#fbfbf9")
                    .theme_color_for(Media::Dark, "#1d1a16"),
            );
            head.errors(Head::new().robots([Robots::NoIndex, Robots::Follow]));
        })
        .with_middleware(|middleware, config| {
            middleware.trust_proxies(config.section::<Proxies>().trusted());
            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests))
                    .append(example_middleware);
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
