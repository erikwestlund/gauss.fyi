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
            concept.equals("slug", "standard-deviation").equals("position", 0).etc()
        })
        .equals("concepts.1.slug", "covariance")
        .equals("concepts.2.slug", "degrees-of-freedom")
        .equals("concepts.3.slug", "normal-distributions-in-nature")
        .equals("concepts.3.position", 3);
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

#[laravel::test]
async fn the_sampling_distributions_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/sampling-distributions")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/SamplingDistributions")
        .equals(
            "concept.title",
            "Why are sample means normally distributed for any population?",
        )
        .satisfies("concept.summary", |summary: String| {
            summary.starts_with("Means of random samples")
        })
        .equals("concept.simulations", json!(["averages"]))
        .equals("simulation", serde_json::Value::Null)
        .equals("exploration", serde_json::Value::Null);
}

#[laravel::test]
async fn the_averages_simulation_has_its_own_url(app: Application) {
    app.get("/concepts/sampling-distributions/averages")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/SamplingDistributions")
        .equals("simulation", "averages");
}

#[laravel::test]
async fn a_simulation_belongs_to_its_own_concept(app: Application) {
    app.get("/concepts/sampling-distributions/genetics")
        .await
        .assert_not_found();
    app.get("/concepts/normal-distributions-in-nature/averages")
        .await
        .assert_not_found();
}

#[laravel::test]
async fn every_page_shares_the_topics_menu(app: Application) {
    app.get("/concepts/normal-distributions-in-nature/genetics")
        .await
        .assert_inertia()
        .equals("topics.0.slug", "standard-deviation")
        .equals("topics.3.slug", "normal-distributions-in-nature")
        .equals("topics.3.simulations.0.label", "Genetics");
}

#[laravel::test]
async fn the_bayes_rule_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/bayes-rule")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/BayesRule")
        .equals("concept.title", "How does Bayes' rule update a probability?")
        .equals("concept.position", 5)
        .equals("concept.simulations", json!(["librarian-or-farmer"]))
        .equals("simulation", serde_json::Value::Null)
        .equals("exploration", serde_json::Value::Null);
}

#[laravel::test]
async fn the_librarian_or_farmer_simulation_has_its_own_url(app: Application) {
    app.get("/concepts/bayes-rule/librarian-or-farmer")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/BayesRule")
        .equals("simulation", "librarian-or-farmer");

    app.get("/concepts/bayes-rule/genetics").await.assert_not_found();
}

#[laravel::test]
async fn the_marginalization_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/marginalization")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/Marginalization")
        .equals("concept.title", "What does it mean to marginalize?")
        .equals("concept.position", 10)
        .equals("concept.simulations", json!(["treatment-study"]))
        .equals("exploration", serde_json::Value::Null);
}

#[laravel::test]
async fn the_treatment_study_simulation_has_its_own_url(app: Application) {
    app.get("/concepts/marginalization/treatment-study")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/Marginalization")
        .equals("simulation", "treatment-study");
    app.get("/concepts/marginalization/averages").await.assert_not_found();
}

#[laravel::test]
async fn the_interaction_effects_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/interaction-effects")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/InteractionEffects")
        .equals("concept.title", "How do interaction effects work in regression?")
        .equals("concept.position", 7)
        .equals("concept.simulations", json!(["blood-pressure"]))
        .equals("simulation", serde_json::Value::Null)
        .equals("exploration", serde_json::Value::Null);
}

#[laravel::test]
async fn the_blood_pressure_simulation_has_its_own_url(app: Application) {
    app.get("/concepts/interaction-effects/blood-pressure")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/InteractionEffects")
        .equals("simulation", "blood-pressure");
    app.get("/concepts/interaction-effects/averages")
        .await
        .assert_not_found();
}

#[laravel::test]
async fn the_topics_menu_lists_interaction_effects(app: Application) -> laravel::Result<()> {
    let topics = Concept::query().order_by(Concept::position.asc()).get().await?;
    let place = topics
        .iter()
        .position(|concept| concept.slug == "interaction-effects")
        .expect("the concept is in the catalog");

    app.get("/")
        .await
        .assert_inertia()
        .equals(&format!("topics.{place}.slug"), "interaction-effects")
        .equals(&format!("topics.{place}.simulations.0.label"), "Blood pressure");

    Ok(())
}

#[laravel::test]
async fn the_logit_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/logit")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/Logit")
        .equals("concept.title", "What is a logit?")
        .equals("concept.simulations", json!(["log-odds"]))
        .equals("simulation", serde_json::Value::Null)
        .equals("exploration", serde_json::Value::Null);
}

#[laravel::test]
async fn the_log_odds_simulation_has_its_own_url(app: Application) {
    app.get("/concepts/logit/log-odds")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/Logit")
        .equals("simulation", "log-odds");
    app.get("/concepts/logit/averages").await.assert_not_found();
}

#[laravel::test]
async fn the_standard_deviation_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/standard-deviation")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/StandardDeviation")
        .equals("concept.title", "What is a standard deviation?")
        .equals("concept.simulations", json!(["spread"]))
        .equals("simulation", serde_json::Value::Null);
}

#[laravel::test]
async fn the_spread_simulation_has_its_own_url(app: Application) {
    app.get("/concepts/standard-deviation/spread")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/StandardDeviation")
        .equals("simulation", "spread");
    app.get("/concepts/standard-deviation/log-odds")
        .await
        .assert_not_found();
}

#[laravel::test]
async fn the_index_groups_questions_into_sections(app: Application) {
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/Index")
        .has_count("sections", 3)
        .equals("sections.0.title", "Statistical fundamentals")
        .equals("sections.0.concepts.0.slug", "standard-deviation")
        .equals("sections.0.concepts.1.slug", "covariance")
        .equals("sections.0.concepts.2.slug", "degrees-of-freedom")
        .equals("sections.1.title", "Least squares regression")
        .equals("sections.1.concepts.0.slug", "linear-regression")
        .equals("sections.2.title", "Logistic regression")
        .equals("sections.2.concepts.0.slug", "logit")
        .has_count("sections.2.concepts", 3);
}

#[laravel::test]
async fn the_covariance_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/covariance/paired-data")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/Covariance")
        .equals("concept.title", "What is covariance?")
        .equals("simulation", "paired-data");
    app.get("/concepts/covariance/spread").await.assert_not_found();
}

#[laravel::test]
async fn the_degrees_of_freedom_concept_renders_its_own_page(app: Application) {
    app.get("/concepts/degrees-of-freedom/free-values")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Concepts/DegreesOfFreedom")
        .equals("concept.title", "What are degrees of freedom?")
        .equals("simulation", "free-values");
}
