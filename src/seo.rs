use laravel::head::schema::{Person, Thing};
use laravel::url;

pub const SITE_NAME: &str = "gauss.fyi";
pub const SITE_DESCRIPTION: &str = "Interactive statistics simulations that run in the browser, built on real data.";

/// The site's author, credited in structured data on every page that names one.
pub fn author() -> Person {
    Person::new()
        .name("Erik Westlund")
        .url("https://erik-westlund.academic.page")
        .same_as(["https://github.com/erikwestlund"])
}

/// The site itself, for `isPartOf` and `about` references from individual pages.
pub fn website() -> Thing {
    Thing::new("WebSite").set("name", SITE_NAME).set("url", url::to("/"))
}
