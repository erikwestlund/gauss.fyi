use laravel::feature;
use laravel::head::{self, Head, Robots};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::Sometimes;
use serde::Deserialize;

use crate::cms::{self, BlockInput, CmsError, PageUpdateInput, SeriesUpdateInput};
use crate::features;

#[derive(Deserialize)]
pub struct PageRouteParams {
    pub concept: String,
    pub page: String,
}

#[derive(Deserialize)]
pub struct RevisionRouteParams {
    pub concept: String,
    pub page: String,
    pub revision: i64,
}

#[derive(Deserialize)]
pub struct ConceptRouteParams {
    pub concept: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct UpdatePageForm {
    /// Left out keeps the override; sent blank clears it.
    pub page_title: Sometimes<Option<String>>,
    pub page_summary: Sometimes<Option<String>>,
    pub blocks: Vec<BlockInput>,
    pub note: Option<String>,
    #[serde(default)]
    pub publish: bool,
}

#[laravel::input]
#[validate(anyone)]
pub struct NoteForm {
    pub note: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct RestoreRevisionForm {
    pub note: Option<String>,
    #[serde(default)]
    pub publish: bool,
}

#[laravel::input]
#[validate(anyone)]
pub struct UpdateSeriesForm {
    #[validate(required, max_length(255))]
    pub title: String,
    #[validate(required, max_length(2000))]
    pub summary: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct VisibilityForm {
    pub visible: bool,
}

/// Lists every series and its sub-pages with draft status and production visibility toggles.
pub async fn index() -> laravel::Result<Page> {
    let series = cms::list_series().await?;
    let site_pages = cms::list_site_pages().await?;
    head::merge(
        Head::new()
            .title("Content editor")
            .robots([Robots::NoIndex, Robots::NoFollow]),
    );

    Ok(inertia::render(
        "Admin/Index",
        props! { series, sitePages => site_pages },
    ))
}

/// Renders the single-page editor for all text blocks on one sub-page.
pub async fn edit(Params(params): Params<PageRouteParams>) -> laravel::Result<Page> {
    let editable = cms::load_editable_page(&params.concept, &params.page)
        .await?
        .or_abort(404)?;

    head::merge(
        Head::new()
            .title(match &editable.concept {
                Some(concept) => format!("Edit {} — {}", editable.page.label, concept.title),
                None => format!("Edit {}", editable.page.label),
            })
            .robots([Robots::NoIndex, Robots::NoFollow]),
    );

    Ok(inertia::render(
        "Admin/EditPage",
        props! {
            concept => editable.concept,
            visibleInProduction => editable.visible_in_production,
            page => editable.page,
            blocks => editable.blocks,
            revisions => editable.revisions,
        },
    ))
}

/// Saves all text blocks on a page as a draft, or publishes immediately when `publish` is true.
pub async fn update(
    Params(params): Params<PageRouteParams>,
    Valid(form): Valid<UpdatePageForm>,
) -> laravel::Result<Redirect> {
    let url = format!("/admin/concepts/{}/{}", params.concept, params.page);
    let publish = form.publish;
    let input = PageUpdateInput {
        page_title: override_request(form.page_title),
        page_summary: override_request(form.page_summary),
        blocks: form.blocks,
        note: form.note,
        publish,
    };

    match cms::save_page(&params.concept, &params.page, input, "web").await {
        Ok(Some(_)) => {
            let status = if publish { "Changes published." } else { "Draft saved." };
            Ok(Redirect::to(url).with("status", status))
        }
        Ok(None) => Err(laravel::abort(404)),
        Err(CmsError::Validation(message)) => Ok(Redirect::to(url).with("error", message)),
        Err(CmsError::Framework(error)) => Err(error),
    }
}

// The CMS reads an empty string as "clear the override", the meaning of a field sent blank.
fn override_request(field: Sometimes<Option<String>>) -> Option<String> {
    field.present().map(|value| value.clone().unwrap_or_default())
}

/// Promotes pending drafts on a page to live published prose.
pub async fn publish(
    Params(params): Params<PageRouteParams>,
    Valid(form): Valid<NoteForm>,
) -> laravel::Result<Redirect> {
    cms::publish_page(&params.concept, &params.page, "web", form.note)
        .await?
        .or_abort(404)?;

    Ok(Redirect::to(format!("/admin/concepts/{}/{}", params.concept, params.page)).with("status", "Draft published."))
}

/// Discards unpublished drafts on a page.
pub async fn discard(
    Params(params): Params<PageRouteParams>,
    Valid(form): Valid<NoteForm>,
) -> laravel::Result<Redirect> {
    cms::discard_draft(&params.concept, &params.page, "web", form.note)
        .await?
        .or_abort(404)?;

    Ok(Redirect::to(format!("/admin/concepts/{}/{}", params.concept, params.page)).with("status", "Draft discarded."))
}

/// Restores a recorded revision snapshot into draft (or publishes directly).
pub async fn restore(
    Params(params): Params<RevisionRouteParams>,
    Valid(form): Valid<RestoreRevisionForm>,
) -> laravel::Result<Redirect> {
    let url = format!("/admin/concepts/{}/{}", params.concept, params.page);
    let publish = form.publish;

    match cms::restore_revision(
        &params.concept,
        &params.page,
        params.revision,
        publish,
        "web",
        form.note,
    )
    .await
    {
        Ok(Some(_)) => {
            let status = if publish {
                format!("Restored and published revision #{}.", params.revision)
            } else {
                format!("Restored revision #{} into draft.", params.revision)
            };
            Ok(Redirect::to(url).with("status", status))
        }
        Ok(None) => Err(laravel::abort(404)),
        Err(CmsError::Validation(message)) => Ok(Redirect::to(url).with("error", message)),
        Err(CmsError::Framework(error)) => Err(error),
    }
}

/// Updates series-level metadata (`concepts` title, summary, tags).
pub async fn update_series(
    Params(params): Params<ConceptRouteParams>,
    Valid(form): Valid<UpdateSeriesForm>,
) -> laravel::Result<Redirect> {
    match cms::update_series(
        &params.concept,
        SeriesUpdateInput {
            title: form.title,
            summary: form.summary,
            tags: form.tags,
        },
    )
    .await
    {
        Ok(Some(_)) => Ok(Redirect::back().with("status", "Series metadata updated.")),
        Ok(None) => Err(laravel::abort(404)),
        Err(CmsError::Validation(message)) => Ok(Redirect::back().with("error", message)),
        Err(CmsError::Framework(error)) => Err(error),
    }
}

/// Toggles whether a series's feature flag is enabled in the feature store.
pub async fn toggle_visibility(
    Params(params): Params<ConceptRouteParams>,
    Valid(form): Valid<VisibilityForm>,
) -> laravel::Result<Redirect> {
    let flag = feature::find(&features::topic_flag_name(&params.concept)).or_abort(404)?;

    if form.visible {
        feature::activate(flag).await?;
    } else {
        feature::deactivate(flag).await?;
    }

    let status = if form.visible {
        format!("Enabled `{}`.", params.concept)
    } else {
        format!("Hidden `{}`.", params.concept)
    };

    Ok(Redirect::back().with("status", status))
}
