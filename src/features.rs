use laravel::config::Section;
use laravel::feature::{self, flag};

use crate::config::topics::Topics;
use crate::models::Concept;

#[flag(name = "topic:standard-deviation")]
pub fn topic_standard_deviation(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("standard-deviation")
}

#[flag(name = "topic:covariance")]
pub fn topic_covariance(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("covariance")
}

#[flag(name = "topic:degrees-of-freedom")]
pub fn topic_degrees_of_freedom(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("degrees-of-freedom")
}

#[flag(name = "topic:normal-distributions-in-nature")]
pub fn topic_normal_distributions_in_nature(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("normal-distributions-in-nature")
}

#[flag(name = "topic:sampling-distributions")]
pub fn topic_sampling_distributions(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("sampling-distributions")
}

#[flag(name = "topic:linear-regression")]
pub fn topic_linear_regression(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("linear-regression")
}

#[flag(name = "topic:interaction-effects")]
pub fn topic_interaction_effects(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("interaction-effects")
}

#[flag(name = "topic:odds-ratio-collapsibility")]
pub fn topic_odds_ratio_collapsibility(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("odds-ratio-collapsibility")
}

#[flag(name = "topic:marginalization")]
pub fn topic_marginalization(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("marginalization")
}

#[flag(name = "topic:logit")]
pub fn topic_logit(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("logit")
}

#[flag(name = "topic:bayes-rule")]
pub fn topic_bayes_rule(topics: Section<Topics>) -> bool {
    topics.is_published_by_default("bayes-rule")
}

pub fn topic_flag_name(slug: &str) -> String {
    format!("topic:{slug}")
}

pub async fn is_topic_enabled(slug: &str) -> laravel::Result<bool> {
    match slug {
        "standard-deviation" => feature::active(topic_standard_deviation).await,
        "covariance" => feature::active(topic_covariance).await,
        "degrees-of-freedom" => feature::active(topic_degrees_of_freedom).await,
        "normal-distributions-in-nature" => feature::active(topic_normal_distributions_in_nature).await,
        "sampling-distributions" => feature::active(topic_sampling_distributions).await,
        "linear-regression" => feature::active(topic_linear_regression).await,
        "interaction-effects" => feature::active(topic_interaction_effects).await,
        "odds-ratio-collapsibility" => feature::active(topic_odds_ratio_collapsibility).await,
        "marginalization" => feature::active(topic_marginalization).await,
        "logit" => feature::active(topic_logit).await,
        "bayes-rule" => feature::active(topic_bayes_rule).await,
        other => Ok(laravel::config().section::<Topics>().is_published_by_default(other)),
    }
}

pub async fn visible_concepts() -> laravel::Result<Vec<Concept>> {
    let concepts = Concept::query().order_by(Concept::position.asc()).get().await?;
    let mut visible = Vec::with_capacity(concepts.len());

    for concept in concepts {
        if is_topic_enabled(&concept.slug).await? {
            visible.push(concept);
        }
    }

    Ok(visible)
}
