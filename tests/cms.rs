use app::models::{Concept, ConceptPage, ContentRevision};
use laravel::testing::prelude::*;
use serde_json::{Value, json};

const TEST_TOKEN: &str = "vault-test-token-12345";

fn cms_app() -> Application {
    app::testing::configure()
        .with_env("CMS_ADMIN_TOKEN", TEST_TOKEN)
        .create()
}

fn locked_app() -> Application {
    app::testing::configure().with_env("CMS_ADMIN_TOKEN", "").create()
}

#[laravel::test(app = cms_app)]
async fn admin_routes_require_a_valid_token_session(app: Application) {
    app.get("/admin").await.assert_redirect_to("/admin/login");
    app.get("/admin/concepts/normal-distributions-in-nature/genetics")
        .await
        .assert_redirect_to("/admin/login");

    // Wrong token is rejected.
    let failed = app.post("/admin/login").form([("token", "wrong-token")]).await;
    failed.assert_redirect_to("/admin/login");
    app.get("/admin")
        .with_cookies_from(&failed)
        .await
        .assert_redirect_to("/admin/login");

    // Valid token signs in and grants access to the dashboard and editor.
    let signed_in = app.post("/admin/login").form([("token", TEST_TOKEN)]).await;
    signed_in.assert_redirect_to("/admin");

    app.get("/admin")
        .with_cookies_from(&signed_in)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Index")
        .has_count("series", 11);

    app.get("/admin/concepts/normal-distributions-in-nature/genetics")
        .with_cookies_from(&signed_in)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/EditPage")
        .equals("concept.slug", "normal-distributions-in-nature")
        .equals("page.slug", "genetics")
        .has_count("blocks", 7);

    // Signing out invalidates the session and locks `/admin` again.
    let signed_out = app.post("/admin/logout").with_cookies_from(&signed_in).await;
    signed_out.assert_redirect_to("/admin/login");
    app.get("/admin")
        .with_cookies_from(&signed_out)
        .await
        .assert_redirect_to("/admin/login");
}

#[laravel::test(app = locked_app)]
async fn empty_token_keeps_admin_and_mcp_locked(app: Application) {
    app.post("/admin/login").form([("token", "")]).await.assert_redirect();
    app.get("/admin").await.assert_redirect_to("/admin/login");

    app.post("/mcp")
        .header("authorization", "Bearer ")
        .json(json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {} }))
        .await
        .assert_status(StatusCode::UNAUTHORIZED);
}

#[laravel::test(app = cms_app)]
async fn saving_drafts_previewing_publishing_and_restoring_revisions_work_end_to_end(
    app: Application,
) -> laravel::Result<()> {
    // Public visitors never see draft mode even when passing ?draft=1.
    app.get("/concepts/normal-distributions-in-nature/genetics?draft=1")
        .await
        .assert_ok()
        .assert_inertia()
        .equals("previewingDraft", false)
        .equals("content.genetics.blocks.step-1.title", "Height is partially genetic");

    // Sign in as editor and carry the session cookie across requests.
    let signed_in = app.post("/admin/login").form([("token", TEST_TOKEN)]).await;
    signed_in.assert_redirect_to("/admin");

    // Save a draft edit to step-1 without publishing.
    app.put("/admin/concepts/normal-distributions-in-nature/genetics")
        .with_cookies_from(&signed_in)
        .json(json!({
            "note": "Test draft edit",
            "publish": false,
            "blocks": [
                {
                    "block_key": "step-1",
                    "position": 0,
                    "label": "Genes and height",
                    "title": "Draft heading for step one",
                    "body": "Updated draft paragraph with [@silventoinen2003]."
                }
            ]
        }))
        .await
        .assert_redirect_to("/admin/concepts/normal-distributions-in-nature/genetics");

    // Live public page still shows the published heading.
    app.get("/concepts/normal-distributions-in-nature/genetics")
        .await
        .assert_ok()
        .assert_inertia()
        .equals("previewingDraft", false)
        .equals("content.genetics.blocks.step-1.title", "Height is partially genetic");

    // Editor preview with ?draft=1 shows the unpublished draft.
    app.get("/concepts/normal-distributions-in-nature/genetics?draft=1")
        .with_cookies_from(&signed_in)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("previewingDraft", true)
        .equals("content.genetics.blocks.step-1.title", "Draft heading for step one");

    // Unknown {{slot}} placeholders are rejected and flash an error without saving.
    app.put("/admin/concepts/normal-distributions-in-nature/genetics")
        .with_cookies_from(&signed_in)
        .json(json!({
            "publish": false,
            "blocks": [
                {
                    "block_key": "step-2",
                    "position": 1,
                    "label": "Two copies",
                    "title": "Each person carries two copies",
                    "body": "Broken placeholder {{doesNotExist}}."
                }
            ]
        }))
        .await
        .assert_redirect_to("/admin/concepts/normal-distributions-in-nature/genetics")
        .assert_session_present("error");

    // Publish the pending draft.
    app.post("/admin/concepts/normal-distributions-in-nature/genetics/publish")
        .with_cookies_from(&signed_in)
        .json(json!({ "note": "Ship step 1 update" }))
        .await
        .assert_redirect_to("/admin/concepts/normal-distributions-in-nature/genetics");

    app.get("/concepts/normal-distributions-in-nature/genetics")
        .await
        .assert_ok()
        .assert_inertia()
        .equals("content.genetics.blocks.step-1.title", "Draft heading for step one");

    // Publish a second change, then restore the earlier revision back into draft.
    app.put("/admin/concepts/normal-distributions-in-nature/genetics")
        .with_cookies_from(&signed_in)
        .json(json!({
            "note": "Second published version",
            "publish": true,
            "blocks": [
                {
                    "block_key": "step-1",
                    "position": 0,
                    "label": "Genes and height",
                    "title": "Second published heading",
                    "body": "Second version body."
                }
            ]
        }))
        .await
        .assert_redirect_to("/admin/concepts/normal-distributions-in-nature/genetics");

    let concept = Concept::query()
        .filter(Concept::slug.eq("normal-distributions-in-nature"))
        .first_or_fail()
        .await?;
    let page = ConceptPage::query()
        .filter(ConceptPage::concept_id.eq(concept.id) & ConceptPage::slug.eq("genetics"))
        .first_or_fail()
        .await?;
    let revisions = ContentRevision::query()
        .filter(ContentRevision::concept_page_id.eq(page.id))
        .order_by(ContentRevision::id.asc())
        .get()
        .await?;
    assert!(revisions.len() >= 3);
    let first_publish = revisions.iter().find(|r| r.action == "publish").unwrap();

    app.post(format!(
        "/admin/concepts/normal-distributions-in-nature/genetics/revisions/{}/restore",
        first_publish.id
    ))
    .with_cookies_from(&signed_in)
    .json(json!({ "publish": false }))
    .await
    .assert_redirect_to("/admin/concepts/normal-distributions-in-nature/genetics");

    // Restoring to draft leaves live on "Second published heading" and puts the earlier heading in draft.
    app.get("/concepts/normal-distributions-in-nature/genetics")
        .await
        .assert_ok()
        .assert_inertia()
        .equals("content.genetics.blocks.step-1.title", "Second published heading");

    app.get("/concepts/normal-distributions-in-nature/genetics?draft=1")
        .with_cookies_from(&signed_in)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("content.genetics.blocks.step-1.title", "Draft heading for step one");

    Ok(())
}

#[laravel::test(app = cms_app)]
async fn mcp_endpoint_authenticates_and_runs_cms_tools(app: Application) {
    // Missing Bearer token returns 401.
    app.post("/mcp")
        .json(json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {} }))
        .await
        .assert_status(StatusCode::UNAUTHORIZED);

    let auth = format!("Bearer {TEST_TOKEN}");

    // Initialize + tools/list succeed.
    let init: Value = app
        .post("/mcp")
        .header("authorization", &auth)
        .json(json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {} }))
        .await
        .assert_ok()
        .json();
    assert_eq!(init["result"]["serverInfo"]["name"], "gauss-cms");

    let listed: Value = app
        .post("/mcp")
        .header("authorization", &auth)
        .json(json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {} }))
        .await
        .assert_ok()
        .json();
    assert!(listed["result"]["tools"].as_array().unwrap().len() >= 9);

    // Read a seeded page via get_page.
    let fetched: Value = app
        .post("/mcp")
        .header("authorization", &auth)
        .json(json!({
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {
                "name": "get_page",
                "arguments": {
                    "concept_slug": "normal-distributions-in-nature",
                    "page_slug": "measurement"
                }
            }
        }))
        .await
        .assert_ok()
        .json();
    assert_eq!(fetched["result"]["isError"], false);
    let page_json: Value = serde_json::from_str(fetched["result"]["content"][0]["text"].as_str().unwrap()).unwrap();
    assert_eq!(page_json["blocks"].as_array().unwrap().len(), 7);

    // Save a draft via MCP, verify search_prose finds it, then publish it via MCP.
    let drafted: Value = app
        .post("/mcp")
        .header("authorization", &auth)
        .json(json!({
            "jsonrpc": "2.0",
            "id": 4,
            "method": "tools/call",
            "params": {
                "name": "save_page_draft",
                "arguments": {
                    "concept_slug": "normal-distributions-in-nature",
                    "page_slug": "measurement",
                    "note": "MCP prose polish",
                    "publish": false,
                    "blocks": [
                        {
                            "block_key": "step-1",
                            "label": "True position",
                            "title": "A star has one exact true position",
                            "body": "Edited via MCP with a unique phrase xylophone-parsec."
                        }
                    ]
                }
            }
        }))
        .await
        .assert_ok()
        .json();
    assert_eq!(drafted["result"]["isError"], false);

    let search: Value = app
        .post("/mcp")
        .header("authorization", &auth)
        .json(json!({
            "jsonrpc": "2.0",
            "id": 5,
            "method": "tools/call",
            "params": {
                "name": "search_prose",
                "arguments": { "query": "xylophone-parsec" }
            }
        }))
        .await
        .assert_ok()
        .json();
    let hits: Value = serde_json::from_str(search["result"]["content"][0]["text"].as_str().unwrap()).unwrap();
    assert_eq!(hits.as_array().unwrap().len(), 1);
    assert_eq!(hits[0]["is_draft"], true);

    // Publish via MCP and confirm the live page reflects it immediately.
    let published: Value = app
        .post("/mcp")
        .header("authorization", &auth)
        .json(json!({
            "jsonrpc": "2.0",
            "id": 6,
            "method": "tools/call",
            "params": {
                "name": "publish_page",
                "arguments": {
                    "concept_slug": "normal-distributions-in-nature",
                    "page_slug": "measurement",
                    "note": "Publish MCP polish"
                }
            }
        }))
        .await
        .assert_ok()
        .json();
    assert_eq!(published["result"]["isError"], false);

    app.get("/concepts/normal-distributions-in-nature/measurement")
        .await
        .assert_ok()
        .assert_inertia()
        .equals(
            "content.measurement.blocks.step-1.title",
            "A star has one exact true position",
        );

    // Confirm MCP recorded revisions with source = "mcp".
    let revs: Value = app
        .post("/mcp")
        .header("authorization", &auth)
        .json(json!({
            "jsonrpc": "2.0",
            "id": 7,
            "method": "tools/call",
            "params": {
                "name": "list_revisions",
                "arguments": {
                    "concept_slug": "normal-distributions-in-nature",
                    "page_slug": "measurement"
                }
            }
        }))
        .await
        .assert_ok()
        .json();
    let rev_list: Value = serde_json::from_str(revs["result"]["content"][0]["text"].as_str().unwrap()).unwrap();
    assert_eq!(rev_list[0]["source"], "mcp");
    assert_eq!(rev_list[0]["action"], "publish");
}

#[laravel::test(app = cms_app)]
async fn every_concept_page_has_valid_seeded_blocks(app: Application) -> laravel::Result<()> {
    let expected = [
        ("normal-distributions-in-nature", "genetics", 7),
        ("normal-distributions-in-nature", "measurement", 7),
        ("normal-distributions-in-nature", "diffusion", 8),
        ("sampling-distributions", "averages", 13),
        ("linear-regression", "heights", 10),
        ("interaction-effects", "blood-pressure", 6),
        ("odds-ratio-collapsibility", "trial", 8),
        ("marginalization", "treatment-study", 8),
        ("logit", "log-odds", 10),
        ("bayes-rule", "librarian-or-farmer", 8),
    ];

    let _ = app;
    for (concept_slug, page_slug, expected_count) in expected {
        let editable = app::cms::load_editable_page(concept_slug, page_slug)
            .await?
            .unwrap_or_else(|| panic!("missing page {concept_slug}/{page_slug}"));
        assert_eq!(
            editable.blocks.len(),
            expected_count,
            "unexpected block count for {concept_slug}/{page_slug}"
        );

        for block in &editable.blocks {
            assert!(
                app::cms::validate_block_slots(&block.block_key, &block.title, &block.body, &block.slots).is_ok(),
                "slot mismatch on {concept_slug}/{page_slug}/{}",
                block.block_key
            );
        }
    }

    Ok(())
}

#[laravel::test(app = cms_app)]
async fn page_overrides_can_be_set_and_cleared_and_feed_the_search_tags(app: Application) {
    let page = "/concepts/logit/log-odds";
    let editor = "/admin/concepts/logit/log-odds";
    let signed_in = app.post("/admin/login").form([("token", TEST_TOKEN)]).await;

    app.put(editor)
        .with_cookies_from(&signed_in)
        .json(json!({
            "page_title": "Odds on a log scale",
            "page_summary": "Why logistic regression is linear in the log-odds.",
            "publish": true,
            "blocks": []
        }))
        .await
        .assert_redirect_to(editor);

    app.get(page)
        .await
        .assert_inertia()
        .equals("content.log-odds.title", "Odds on a log scale");
    app.get(page)
        .await
        .assert_head()
        .title("Odds on a log scale · gauss.fyi")
        .meta("description", "Why logistic regression is linear in the log-odds.")
        .meta("og:title", "Odds on a log scale · gauss.fyi");

    // A draft that blanks the heading clears it in the preview but not on the live page.
    app.put(editor)
        .with_cookies_from(&signed_in)
        .json(json!({ "page_title": "", "publish": false, "blocks": [] }))
        .await
        .assert_redirect_to(editor);

    app.get(page)
        .await
        .assert_inertia()
        .equals("content.log-odds.title", "Odds on a log scale");
    app.get(format!("{page}?draft=1"))
        .with_cookies_from(&signed_in)
        .await
        .assert_inertia()
        .equals("content.log-odds.title", Value::Null)
        .equals(
            "content.log-odds.summary",
            "Why logistic regression is linear in the log-odds.",
        );

    // Publishing the draft clears the heading live; omitting a field leaves it unchanged.
    app.post(format!("{editor}/publish"))
        .with_cookies_from(&signed_in)
        .json(json!({}))
        .await
        .assert_redirect_to(editor);

    app.get(page)
        .await
        .assert_inertia()
        .equals("content.log-odds.title", Value::Null)
        .equals(
            "content.log-odds.summary",
            "Why logistic regression is linear in the log-odds.",
        );
    app.get(page)
        .await
        .assert_head()
        .title("Log odds: What is a logit? · gauss.fyi");
}

#[laravel::test(app = cms_app)]
async fn duplicate_block_keys_are_rejected_without_saving(app: Application) -> laravel::Result<()> {
    let editor = "/admin/concepts/logit/log-odds";
    let signed_in = app.post("/admin/login").form([("token", TEST_TOKEN)]).await;
    let block = json!({ "block_key": "step-1", "label": "One", "title": "Same key", "body": "Text." });

    app.put(editor)
        .with_cookies_from(&signed_in)
        .json(json!({ "publish": false, "blocks": [block.clone(), block] }))
        .await
        .assert_redirect_to(editor)
        .assert_session_present("error");

    let editable = app::cms::load_editable_page("logit", "log-odds").await?.unwrap();
    assert!(!editable.page.has_draft);
    assert!(editable.revisions.is_empty());

    Ok(())
}

#[laravel::test(app = cms_app)]
async fn restoring_a_revision_records_one_restore_entry(app: Application) -> laravel::Result<()> {
    let editor = "/admin/concepts/logit/log-odds";
    let signed_in = app.post("/admin/login").form([("token", TEST_TOKEN)]).await;

    app.put(editor)
        .with_cookies_from(&signed_in)
        .json(json!({ "page_title": "First heading", "publish": true, "blocks": [] }))
        .await
        .assert_redirect_to(editor);
    let first = app::cms::load_editable_page("logit", "log-odds")
        .await?
        .unwrap()
        .revisions[0]
        .id;

    app.post(format!("{editor}/revisions/{first}/restore"))
        .with_cookies_from(&signed_in)
        .json(json!({ "publish": false }))
        .await
        .assert_redirect_to(editor);

    let editable = app::cms::load_editable_page("logit", "log-odds").await?.unwrap();
    let actions: Vec<&str> = editable.revisions.iter().map(|rev| rev.action.as_str()).collect();
    assert_eq!(actions, ["restore", "publish"]);

    Ok(())
}

#[laravel::test(app = cms_app)]
async fn a_block_saved_with_an_empty_body_falls_back_to_the_pages_own_text(app: Application) -> laravel::Result<()> {
    let editor = "/admin/concepts/logit/log-odds";
    let signed_in = app.post("/admin/login").form([("token", TEST_TOKEN)]).await;

    app.put(editor)
        .with_cookies_from(&signed_in)
        .json(json!({
            "publish": true,
            "blocks": [{ "block_key": "step-1", "label": "Odds", "title": "Kept heading", "body": "" }]
        }))
        .await
        .assert_redirect_to(editor)
        .assert_session_missing("error");

    let editable = app::cms::load_editable_page("logit", "log-odds").await?.unwrap();
    let block = editable
        .blocks
        .iter()
        .find(|block| block.block_key == "step-1")
        .unwrap();
    assert_eq!(block.title, "Kept heading");
    assert_eq!(block.body, "");

    Ok(())
}

#[laravel::test(app = cms_app)]
async fn the_about_page_is_edited_as_a_site_page(app: Application) {
    app.get("/about")
        .await
        .assert_ok()
        .assert_inertia()
        .component("About")
        .equals("page.blocks.0.title", "About gauss.fyi")
        .equals("page.blocks.2.key", "ai-statement");

    let signed_in = app.post("/admin/login").form([("token", TEST_TOKEN)]).await;

    app.get("/admin")
        .with_cookies_from(&signed_in)
        .await
        .assert_inertia()
        .has_count("sitePages", 1)
        .equals("sitePages.0.slug", "about");

    app.get("/admin/concepts/site/about")
        .with_cookies_from(&signed_in)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/EditPage")
        .equals("concept", Value::Null)
        .equals("page.slug", "about");

    app.put("/admin/concepts/site/about")
        .with_cookies_from(&signed_in)
        .json(json!({
            "publish": false,
            "blocks": [{
                "block_key": "under-construction",
                "position": 1,
                "label": "Under construction",
                "title": "Still being built",
                "body": "Pages may change."
            }]
        }))
        .await
        .assert_redirect_to("/admin/concepts/site/about");

    app.get("/about?draft=1")
        .with_cookies_from(&signed_in)
        .await
        .assert_inertia()
        .equals("previewingDraft", true)
        .equals("page.blocks.1.title", "Still being built");
    app.get("/about")
        .await
        .assert_inertia()
        .equals("page.blocks.1.title", "Under construction");

    app.post("/admin/concepts/site/about/publish")
        .with_cookies_from(&signed_in)
        .json(json!({ "note": null }))
        .await
        .assert_redirect_to("/admin/concepts/site/about");
    app.get("/about")
        .await
        .assert_inertia()
        .equals("page.blocks.1.title", "Still being built");
}
