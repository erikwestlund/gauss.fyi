use laravel::console::{Console, command};
use laravel::feature;

use crate::features;
use crate::models::Concept;

/// List every topic and whether its feature flag is currently enabled.
#[command("topics:flags")]
pub async fn list_topic_flags(console: &mut Console) -> laravel::Result<()> {
    let concepts = Concept::query().order_by(Concept::position.asc()).get().await?;

    for concept in concepts {
        let enabled = features::is_topic_enabled(&concept.slug).await?;
        let state = if enabled { "enabled" } else { "hidden" };
        console.line(format!("{state:<8} {}  ({})", concept.slug, concept.title));
    }

    Ok(())
}

/// Enable a topic's feature flag in the feature store.
#[command("topics:enable")]
pub async fn enable_topic(
    /// The topic slug, such as `bayes-rule`.
    slug: String,
    console: &mut Console,
) -> laravel::Result<u8> {
    let Some(flag) = feature::find(&features::topic_flag_name(&slug)) else {
        console.error(format!("No topic feature flag exists for `{slug}`."));
        return Ok(1);
    };

    feature::activate(flag).await?;
    console.success(format!("Enabled topic `{slug}`."));

    Ok(0)
}

/// Disable a topic's feature flag in the feature store.
#[command("topics:disable")]
pub async fn disable_topic(
    /// The topic slug, such as `bayes-rule`.
    slug: String,
    console: &mut Console,
) -> laravel::Result<u8> {
    let Some(flag) = feature::find(&features::topic_flag_name(&slug)) else {
        console.error(format!("No topic feature flag exists for `{slug}`."));
        return Ok(1);
    };

    feature::deactivate(flag).await?;
    console.success(format!("Disabled topic `{slug}`."));

    Ok(0)
}
