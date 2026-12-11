use app::config::topics::DEFAULT_PRODUCTION_TOPICS;
use app::features;
use app::models::{Concept, Exploration};
use laravel::feature;
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::url;

fn production_defaults_app() -> Application {
    app::testing::configure()
        .with_env("PUBLISHED_TOPICS", DEFAULT_PRODUCTION_TOPICS.join(","))
        .create()
}

fn custom_subset_app() -> Application {
    app::testing::configure()
        .with_env("PUBLISHED_TOPICS", "normal-distributions-in-nature,bayes-rule")
        .create()
}

#[laravel::test(app = production_defaults_app)]
async fn only_enabled_topics_appear_on_the_index_and_in_the_menu(app: Application) {
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/Index")
        .has_count("concepts", 5)
        .equals("concepts.0.slug", "standard-deviation")
        .equals("concepts.1.slug", "covariance")
        .equals("concepts.2.slug", "normal-distributions-in-nature")
        .equals("concepts.3.slug", "sampling-distributions")
        .equals("concepts.4.slug", "linear-regression")
        .has_count("topics", 5);
}

#[laravel::test(app = production_defaults_app)]
async fn hidden_topics_return_not_found_and_stay_out_of_the_sitemap(app: Application) -> laravel::Result<()> {
    for slug in [
        "degrees-of-freedom",
        "interaction-effects",
        "odds-ratio-collapsibility",
        "marginalization",
        "logit",
        "bayes-rule",
    ] {
        app.get(format!("/concepts/{slug}")).await.assert_not_found();
    }

    app.get("/concepts/bayes-rule/librarian-or-farmer")
        .await
        .assert_not_found();
    app.get("/tags/bayes").await.assert_not_found();
    app.get("/tags/interaction-effects").await.assert_not_found();

    let sitemap = app.get("/sitemap.xml").await;
    sitemap
        .assert_ok()
        .assert_see(&url::to("/concepts/standard-deviation"))
        .assert_see(&url::to("/concepts/covariance"))
        .assert_see(&url::to("/concepts/normal-distributions-in-nature/genetics"))
        .assert_see(&url::to("/concepts/sampling-distributions/averages"))
        .assert_see(&url::to("/concepts/linear-regression/heights"))
        .assert_dont_see("bayes-rule")
        .assert_dont_see("interaction-effects")
        .assert_dont_see("/tags/bayes");

    let bayes = Concept::query()
        .filter(Concept::slug.eq("bayes-rule"))
        .first_or_fail()
        .await?;
    let exploration = create!(Exploration {
        id: "hiddenEXP1",
        concept_id: bayes.id,
        state: json!({ "step": 0 }),
        seed: 1_i64,
    })
    .await?;

    app.get(format!("/e/{}", exploration.id)).await.assert_not_found();

    Ok(())
}

#[laravel::test(app = production_defaults_app)]
async fn enabling_a_feature_flag_exposes_its_topic_and_tags(app: Application) {
    feature::fake(features::topic_bayes_rule, true);

    app.get("/concepts/bayes-rule/librarian-or-farmer")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/BayesRule");

    app.get("/tags/bayes")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Tags/Show")
        .has_count("concepts", 1)
        .equals("concepts.0.slug", "bayes-rule");
}

#[laravel::test(app = custom_subset_app)]
async fn published_topics_env_selects_an_explicit_subset(app: Application) {
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .has_count("concepts", 2)
        .equals("concepts.0.slug", "normal-distributions-in-nature")
        .equals("concepts.1.slug", "bayes-rule");

    app.get("/concepts/linear-regression").await.assert_not_found();
    app.get("/concepts/bayes-rule").await.assert_ok();
}
