use app::models::{Concept, Exploration};
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::url;

const PAGE: &str = "/concepts/odds-ratio-collapsibility";
const TRIAL: &str = "/concepts/odds-ratio-collapsibility/trial";
const TITLE: &str = "Why does adjusting for a covariate change an odds ratio in a randomized trial?";

#[laravel::test]
async fn the_odds_ratio_concept_renders_its_own_page(app: Application) {
    app.get(PAGE)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/OddsRatioCollapsibility")
        .equals("concept.title", TITLE)
        .equals("concept.position", 5)
        .equals("concept.simulations", json!(["trial"]))
        .equals("simulation", serde_json::Value::Null)
        .equals("exploration", serde_json::Value::Null);
}

#[laravel::test]
async fn the_trial_simulation_has_its_own_url(app: Application) {
    app.get(TRIAL)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/OddsRatioCollapsibility")
        .equals("simulation", "trial");
}

#[laravel::test]
async fn the_trial_simulation_belongs_to_its_own_concept(app: Application) {
    app.get("/concepts/odds-ratio-collapsibility/averages")
        .await
        .assert_not_found();
    app.get("/concepts/sampling-distributions/trial")
        .await
        .assert_not_found();
}

#[laravel::test]
async fn the_index_lists_the_odds_ratio_concept(app: Application) {
    app.get("/").await.assert_ok().assert_see(TITLE);
}

#[laravel::test]
async fn the_trial_page_has_search_and_sharing_tags(app: Application) {
    app.get(TRIAL)
        .await
        .assert_head()
        .title(&format!("Trial: {TITLE} · gauss.fyi"))
        .link("canonical", &url::to(TRIAL))
        .meta("og:image", &url::to("/og/odds-ratio-collapsibility/trial.png"))
        .schema("LearningResource")
        .schema("BreadcrumbList")
        .missing("robots");
}

#[laravel::test]
async fn the_bare_odds_ratio_url_points_at_the_trial_simulation(app: Application) {
    app.get(PAGE).await.assert_head().link("canonical", &url::to(TRIAL));
}

#[laravel::test]
async fn the_sitemap_lists_the_trial_simulation(app: Application) {
    app.get("/sitemap.xml")
        .await
        .assert_ok()
        .assert_see(&format!("<loc>{}</loc>", url::to(TRIAL)));
}

#[laravel::test]
async fn a_saved_trial_exploration_restores_on_its_page(app: Application) -> laravel::Result<()> {
    let concept = Concept::query()
        .filter(Concept::slug.eq("odds-ratio-collapsibility"))
        .first_or_fail()
        .await?;
    let exploration = create!(Exploration {
        id: "oddsRATIO1",
        concept_id: concept.id,
        state: json!({ "version": 1, "step": 4, "orZ": 30 }),
        seed: 7_i64,
    })
    .await?;

    app.get(format!("/e/{}", exploration.id))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/OddsRatioCollapsibility")
        .equals("exploration.state.orZ", 30)
        .equals("exploration.seed", 7);

    Ok(())
}
