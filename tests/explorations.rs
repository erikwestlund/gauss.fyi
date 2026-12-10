use app::models::{Concept, Exploration};
use laravel::model::create;
use laravel::testing::prelude::*;

async fn normal_in_nature() -> laravel::Result<Concept> {
    Concept::query()
        .filter(Concept::slug.eq("normal-distributions-in-nature"))
        .first_or_fail()
        .await
}

#[laravel::test]
async fn saving_an_exploration_redirects_to_its_share_url(app: Application) -> laravel::Result<()> {
    let concept = normal_in_nature().await?;

    app.post("/explorations")
        .json(json!({
            "concept_slug": "normal-distributions-in-nature",
            "state": { "version": 2, "example": "genetics", "k": 12, "n": 500 },
            "seed": 42,
        }))
        .await
        .assert_redirect_contains("/e/");

    let saved = Exploration::query()
        .filter(Exploration::concept_id.eq(concept.id))
        .first_or_fail()
        .await?;
    assert_eq!(saved.id.len(), 10);
    assert_eq!(saved.seed, 42);
    assert_eq!(saved.state["k"], 12);

    Ok(())
}

#[laravel::test]
async fn a_saved_exploration_restores_its_concept_page(app: Application) -> laravel::Result<()> {
    let concept = normal_in_nature().await?;
    let exploration = create!(Exploration {
        id: "abcDEF1234",
        concept_id: concept.id,
        state: json!({ "version": 1, "k": 30 }),
        seed: 7_i64,
    })
    .await?;

    app.get(format!("/e/{}", exploration.id))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/NormalInNature")
        .equals("concept.slug", "normal-distributions-in-nature")
        .equals("exploration.seed", 7)
        .equals("exploration.state.k", 30);

    Ok(())
}

#[laravel::test]
async fn an_unknown_exploration_is_not_found(app: Application) {
    app.get("/e/doesnotexist").await.assert_not_found();
}

#[laravel::test]
async fn an_unknown_concept_is_rejected(app: Application) {
    app.post("/explorations")
        .json(json!({ "concept_slug": "nope", "state": {}, "seed": 1 }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["concept_slug"]);
}

#[laravel::test]
async fn state_must_be_an_object(app: Application) {
    for state in [json!([1, 2]), json!("k=3"), json!(5)] {
        app.post("/explorations")
            .json(json!({ "concept_slug": "normal-distributions-in-nature", "state": state, "seed": 1 }))
            .await
            .assert_unprocessable()
            .assert_invalid(&["state"]);
    }
}

#[laravel::test]
async fn oversized_state_is_rejected(app: Application) {
    let padding = "x".repeat(9_000);

    app.post("/explorations")
        .json(json!({ "concept_slug": "normal-distributions-in-nature", "state": { "padding": padding }, "seed": 1 }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["state"]);
}

#[laravel::test]
async fn seed_is_required_and_must_fit_in_32_bits(app: Application) {
    for seed in [json!(null), json!(-1), json!(4_294_967_296_u64), json!("abc")] {
        app.post("/explorations")
            .json(json!({ "concept_slug": "normal-distributions-in-nature", "state": {}, "seed": seed }))
            .await
            .assert_unprocessable()
            .assert_invalid(&["seed"]);
    }
}

#[laravel::test]
async fn a_drawn_population_is_saved_with_its_exploration(app: Application) -> laravel::Result<()> {
    app.post("/explorations")
        .json(json!({
            "concept_slug": "sampling-distributions",
            "state": { "version": 1, "population": "commute", "heights": [0.5, 0.0, 1.0], "k": 10, "n": 10000, "step": 4 },
            "seed": 7,
        }))
        .await
        .assert_redirect_contains("/e/");

    let saved = Exploration::query()
        .latest(Exploration::created_at)
        .first_or_fail()
        .await?;
    assert_eq!(saved.state["heights"], json!([0.5, 0.0, 1.0]));

    app.get(format!("/e/{}", saved.id))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/SamplingDistributions")
        .equals("exploration.state.population", "commute");

    Ok(())
}

#[laravel::test]
async fn an_interaction_exploration_restores_its_page(app: Application) -> laravel::Result<()> {
    app.post("/explorations")
        .json(json!({
            "concept_slug": "interaction-effects",
            "state": { "version": 1, "step": 3, "age": 62, "b3": null, "centered": 1, "n": 300, "subset": 2 },
            "seed": 11,
        }))
        .await
        .assert_redirect_contains("/e/");

    let saved = Exploration::query()
        .latest(Exploration::created_at)
        .first_or_fail()
        .await?;

    app.get(format!("/e/{}", saved.id))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/InteractionEffects")
        .equals("exploration.state.age", 62)
        .equals("exploration.state.b3", serde_json::Value::Null)
        .equals("exploration.seed", 11);

    Ok(())
}
