use app::models::Concept;
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_index_lists_concepts_in_order(app: Application) {
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/Index")
        .first("concepts", |concept| {
            concept
                .equals("slug", "normal-distributions-in-nature")
                .equals("position", 1)
                .etc()
        });
}

#[laravel::test]
async fn a_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/normal-distributions-in-nature")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/NormalInNature")
        .equals("concept.title", "Why do normal distributions show up in nature?")
        .equals("exploration", serde_json::Value::Null);
}

#[laravel::test]
async fn every_concept_has_a_page_component(app: Application) -> laravel::Result<()> {
    for concept in Concept::query().get().await? {
        app.get(format!("/concepts/{}", concept.slug))
            .await
            .assert_ok()
            .assert_inertia()
            .component(&concept.component);
    }

    Ok(())
}

#[laravel::test]
async fn an_unknown_concept_is_not_found(app: Application) {
    app.get("/concepts/no-such-concept").await.assert_not_found();
}

#[laravel::test]
async fn each_simulation_has_its_own_url(app: Application) {
    for simulation in ["measurement", "genetics", "diffusion"] {
        app.get(format!("/concepts/normal-distributions-in-nature/{simulation}"))
            .await
            .assert_ok()
            .assert_inertia()
            .component("Concepts/NormalInNature")
            .equals("simulation", simulation);
    }
}

#[laravel::test]
async fn an_unknown_simulation_is_not_found(app: Application) {
    app.get("/concepts/normal-distributions-in-nature/weather")
        .await
        .assert_not_found();
}
