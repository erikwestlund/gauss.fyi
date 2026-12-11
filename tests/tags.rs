use laravel::testing::prelude::*;
use laravel::url;

#[laravel::test]
async fn the_tags_index_lists_visible_tags_with_counts(app: Application) {
    app.get("/tags")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Tags/Index")
        .equals("tags.0.slug", "regression")
        .equals("tags.0.label", "Regression")
        .equals("tags.0.count", 6);
}

#[laravel::test]
async fn a_tag_page_lists_matching_concepts(app: Application) {
    app.get("/tags/regression")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Tags/Show")
        .equals("tag.slug", "regression")
        .equals("tag.label", "Regression")
        .has_count("concepts", 6)
        .equals("concepts.0.slug", "covariance")
        .equals("concepts.1.slug", "linear-regression")
        .equals("concepts.2.slug", "interaction-effects")
        .equals("concepts.3.slug", "logit")
        .equals("concepts.4.slug", "odds-ratio-collapsibility")
        .equals("concepts.5.slug", "marginalization");

    app.get("/tags/bayes")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Tags/Show")
        .equals("tag.label", "Bayes")
        .has_count("concepts", 1)
        .equals("concepts.0.slug", "bayes-rule");

    app.get("/tags/interaction-effects")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Tags/Show")
        .equals("tag.label", "Interaction effects")
        .has_count("concepts", 1)
        .equals("concepts.0.slug", "interaction-effects");
}

#[laravel::test]
async fn an_unknown_tag_is_not_found(app: Application) {
    app.get("/tags/no-such-tag").await.assert_not_found();
}

#[laravel::test]
async fn tag_pages_have_search_metadata_and_appear_in_the_sitemap(app: Application) {
    app.get("/tags/regression")
        .await
        .assert_ok()
        .assert_head()
        .title("Regression · gauss.fyi")
        .link("canonical", &url::to("/tags/regression"))
        .schema("BreadcrumbList");

    app.get("/sitemap.xml")
        .await
        .assert_ok()
        .assert_see(&format!("<loc>{}</loc>", url::to("/tags")))
        .assert_see(&format!("<loc>{}</loc>", url::to("/tags/regression")))
        .assert_see(&format!("<loc>{}</loc>", url::to("/tags/bayes")));
}
