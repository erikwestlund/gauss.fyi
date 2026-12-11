use laravel::testing::prelude::*;
use laravel::url;

const GENETICS: &str = "/concepts/normal-distributions-in-nature/genetics";

#[laravel::test]
async fn a_simulation_page_has_search_and_sharing_tags(app: Application) {
    app.get(GENETICS)
        .await
        .assert_head()
        .title("Genetics: Why do normal distributions show up in nature? · gauss.fyi")
        .link("canonical", &url::to(GENETICS))
        .meta("og:image", &url::to("/og/normal-distributions-in-nature/genetics.png"))
        .meta("twitter:card", "summary_large_image")
        .meta("og:url", &url::to(GENETICS))
        .meta("og:locale", "en_US")
        .schema("LearningResource")
        .schema("BreadcrumbList")
        .missing("robots");
}

#[laravel::test]
async fn a_bare_concept_url_points_at_its_first_simulation(app: Application) {
    app.get("/concepts/normal-distributions-in-nature")
        .await
        .assert_head()
        .link("canonical", &url::to(GENETICS));
}

#[laravel::test]
async fn the_sitemap_lists_every_simulation(app: Application) {
    let response = app.get("/sitemap.xml").await;

    response
        .assert_ok()
        .assert_header("content-type", "application/xml; charset=utf-8");
    for simulation in ["genetics", "measurement", "diffusion"] {
        let location = url::to(&format!("/concepts/normal-distributions-in-nature/{simulation}"));
        response.assert_see(&format!("<loc>{location}</loc>"));
    }
}

#[laravel::test]
async fn robots_keeps_crawlers_out_outside_production(app: Application) {
    app.get("/robots.txt").await.assert_ok().assert_see("Disallow: /");
}

#[laravel::test]
async fn sharing_card_pages_exist_only_locally(app: Application) {
    app.get("/og-cards").await.assert_not_found();
    app.get("/og-cards/normal-distributions-in-nature/genetics")
        .await
        .assert_not_found();
}

#[laravel::test]
async fn the_bayes_rule_simulation_has_search_and_sharing_tags(app: Application) {
    let path = "/concepts/bayes-rule/librarian-or-farmer";

    app.get(path)
        .await
        .assert_head()
        .title("Librarian or farmer: How does Bayes' rule update a probability? · gauss.fyi")
        .link("canonical", &url::to(path))
        .meta("og:image", &url::to("/og/bayes-rule/librarian-or-farmer.png"));

    app.get("/sitemap.xml")
        .await
        .assert_see(&format!("<loc>{}</loc>", url::to(path)));
}

#[laravel::test]
async fn the_marginalization_page_has_search_and_sharing_tags(app: Application) {
    let path = "/concepts/marginalization/treatment-study";

    app.get(path)
        .await
        .assert_head()
        .title("Treatment study: What does it mean to marginalize? · gauss.fyi")
        .link("canonical", &url::to(path))
        .meta("og:image", &url::to("/og/marginalization/treatment-study.png"))
        .schema("LearningResource");
    app.get("/sitemap.xml")
        .await
        .assert_see(&format!("<loc>{}</loc>", url::to(path)));
}

#[laravel::test]
async fn the_interaction_effects_page_has_search_and_sharing_tags(app: Application) {
    let page = "/concepts/interaction-effects/blood-pressure";

    app.get(page)
        .await
        .assert_head()
        .title("Blood pressure: How do interaction effects work in regression? · gauss.fyi")
        .link("canonical", &url::to(page))
        .meta("og:image", &url::to("/og/interaction-effects/blood-pressure.png"))
        .schema("LearningResource");
    app.get("/concepts/interaction-effects")
        .await
        .assert_head()
        .link("canonical", &url::to(page));
    app.get("/sitemap.xml")
        .await
        .assert_see(&format!("<loc>{}</loc>", url::to(page)));
}

#[laravel::test]
async fn the_about_page_has_its_own_title_and_is_in_the_sitemap(app: Application) {
    app.get("/about")
        .await
        .assert_ok()
        .assert_head()
        .title("About · gauss.fyi")
        .link("canonical", &url::to("/about"));

    app.get("/sitemap.xml")
        .await
        .assert_see(&format!("<loc>{}</loc>", url::to("/about")));
}

#[laravel::test]
async fn the_logit_page_has_search_and_sharing_tags(app: Application) {
    app.get("/concepts/logit/log-odds")
        .await
        .assert_head()
        .title("Log odds: What is a logit? · gauss.fyi")
        .link("canonical", &url::to("/concepts/logit/log-odds"))
        .meta("og:image", &url::to("/og/logit/log-odds.png"))
        .schema("LearningResource");
}

#[laravel::test]
async fn the_home_and_about_pages_describe_the_site(app: Application) {
    app.get("/")
        .await
        .assert_head()
        .meta("og:url", &url::to("/"))
        .schema("WebSite")
        .schema("ItemList");

    app.get("/about")
        .await
        .assert_head()
        .meta("og:url", &url::to("/about"))
        .schema("AboutPage");
}

#[laravel::test]
async fn tag_pages_have_sharing_urls(app: Application) {
    app.get("/tags").await.assert_head().meta("og:url", &url::to("/tags"));
    app.get("/tags/regression")
        .await
        .assert_head()
        .meta("og:url", &url::to("/tags/regression"))
        .schema("BreadcrumbList");
}
