use app::models::{Concept, Exploration};
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::url;

const HEIGHTS: &str = "/concepts/linear-regression/heights";

#[laravel::test]
async fn the_index_lists_linear_regression_first_under_least_squares_regression(app: Application) {
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/Index")
        .equals("sections.1.title", "Least squares regression")
        .equals("sections.1.concepts.0.slug", "linear-regression")
        .equals("sections.1.concepts.0.position", 6);
}

#[laravel::test]
async fn the_linear_regression_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/linear-regression")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/LinearRegression")
        .equals("concept.title", "What is a regression line, really?")
        .equals("concept.simulations", json!(["heights"]))
        .equals("simulation", serde_json::Value::Null)
        .equals("exploration", serde_json::Value::Null);
}

#[laravel::test]
async fn the_heights_simulation_has_its_own_url(app: Application) {
    app.get(HEIGHTS)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/LinearRegression")
        .equals("simulation", "heights");
}

#[laravel::test]
async fn the_heights_simulation_belongs_to_linear_regression_only(app: Application) {
    app.get("/concepts/linear-regression/averages").await.assert_not_found();
    app.get("/concepts/sampling-distributions/heights")
        .await
        .assert_not_found();
}

#[laravel::test]
async fn the_heights_simulation_has_search_and_sharing_tags(app: Application) {
    app.get(HEIGHTS)
        .await
        .assert_head()
        .title("Heights: What is a regression line, really? · gauss.fyi")
        .link("canonical", &url::to(HEIGHTS))
        .meta("og:image", &url::to("/og/linear-regression/heights.png"))
        .schema("LearningResource")
        .schema("BreadcrumbList")
        .missing("robots");
}

#[laravel::test]
async fn the_bare_linear_regression_url_points_at_the_heights_simulation(app: Application) {
    app.get("/concepts/linear-regression")
        .await
        .assert_head()
        .link("canonical", &url::to(HEIGHTS));
}

#[laravel::test]
async fn the_sitemap_lists_the_heights_simulation(app: Application) {
    app.get("/sitemap.xml")
        .await
        .assert_ok()
        .assert_see(&format!("<loc>{}</loc>", url::to(HEIGHTS)));
}

#[laravel::test]
async fn a_saved_regression_exploration_restores_on_its_page(app: Application) -> laravel::Result<()> {
    let concept = Concept::query()
        .filter(Concept::slug.eq("linear-regression"))
        .first_or_fail()
        .await?;
    let exploration = create!(Exploration {
        id: "regRESS123",
        concept_id: concept.id,
        state: json!({ "version": 1, "params": [20.0, 0.7, -5.0, 2.5], "step": 3 }),
        seed: 7_i64,
    })
    .await?;

    app.get(format!("/e/{}", exploration.id))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/LinearRegression")
        .equals("concept.slug", "linear-regression")
        .equals("exploration.seed", 7)
        .equals("exploration.state.step", 3);

    Ok(())
}
