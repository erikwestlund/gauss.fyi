use laravel::feature;
use laravel::prelude::*;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::cms::{self, BlockInput, CmsError, PageUpdateInput, SeriesUpdateInput};
use crate::features;

const MCP_PROTOCOL_VERSION: &str = "2025-03-26";

#[derive(Deserialize)]
struct RpcRequest {
    #[allow(dead_code)]
    jsonrpc: Option<String>,
    id: Option<Value>,
    method: String,
    #[serde(default)]
    params: Value,
}

#[derive(Deserialize)]
struct ToolCallParams {
    name: String,
    #[serde(default)]
    arguments: Value,
}

/// Streamable HTTP MCP JSON-RPC 2.0 endpoint (`POST /mcp`).
pub async fn handle(raw_body: String) -> Response {
    let rpc: RpcRequest = match serde_json::from_str(&raw_body) {
        Ok(parsed) => parsed,
        Err(error) => {
            return rpc_error(None, -32700, format!("Invalid JSON-RPC payload: {error}"));
        }
    };

    // Notifications carry no `id` and expect `202 Accepted` with no body.
    if rpc.id.is_none() || rpc.method.starts_with("notifications/") {
        return "".with_status(StatusCode::ACCEPTED);
    }

    let id = rpc.id.clone();
    match rpc.method.as_str() {
        "initialize" => rpc_result(
            id,
            json!({
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {
                    "tools": {}
                },
                "serverInfo": {
                    "name": "gauss-cms",
                    "version": env!("CARGO_PKG_VERSION")
                }
            }),
        ),
        "ping" => rpc_result(id, json!({})),
        "tools/list" => rpc_result(id, json!({ "tools": tool_definitions() })),
        "tools/call" => {
            let call: ToolCallParams = match serde_json::from_value(rpc.params) {
                Ok(parsed) => parsed,
                Err(error) => return rpc_error(id, -32602, format!("Invalid tools/call params: {error}")),
            };
            match dispatch_tool(&call.name, call.arguments).await {
                Ok(payload) => rpc_result(
                    id,
                    json!({
                        "content": [{
                            "type": "text",
                            "text": serde_json::to_string_pretty(&payload).unwrap_or_else(|_| payload.to_string())
                        }],
                        "isError": false
                    }),
                ),
                Err(message) => rpc_result(
                    id,
                    json!({
                        "content": [{
                            "type": "text",
                            "text": message
                        }],
                        "isError": true
                    }),
                ),
            }
        }
        other => rpc_error(id, -32601, format!("Method not found: {other}")),
    }
}

fn rpc_result(id: Option<Value>, result: Value) -> Response {
    Json(json!({
        "jsonrpc": "2.0",
        "id": id.unwrap_or(Value::Null),
        "result": result
    }))
    .into_response()
}

fn rpc_error(id: Option<Value>, code: i32, message: String) -> Response {
    Json(json!({
        "jsonrpc": "2.0",
        "id": id.unwrap_or(Value::Null),
        "error": {
            "code": code,
            "message": message
        }
    }))
    .into_response()
}

async fn dispatch_tool(name: &str, args: Value) -> Result<Value, String> {
    match name {
        "list_series" => {
            let series = cms::list_series().await.map_err(|e| e.to_string())?;
            serde_json::to_value(series).map_err(|e| e.to_string())
        }
        "get_page" => {
            #[derive(Deserialize)]
            struct Args {
                concept_slug: String,
                page_slug: String,
            }
            let Args {
                concept_slug,
                page_slug,
            } = serde_json::from_value(args).map_err(|e| format!("Invalid arguments: {e}"))?;
            let page = cms::load_editable_page(&concept_slug, &page_slug)
                .await
                .map_err(|e| e.to_string())?
                .ok_or_else(|| format!("Page `{concept_slug}/{page_slug}` not found."))?;
            serde_json::to_value(page).map_err(|e| e.to_string())
        }
        "update_series" => {
            #[derive(Deserialize)]
            struct Args {
                concept_slug: String,
                title: String,
                summary: String,
                #[serde(default)]
                tags: Vec<String>,
            }
            let Args {
                concept_slug,
                title,
                summary,
                tags,
            } = serde_json::from_value(args).map_err(|e| format!("Invalid arguments: {e}"))?;
            let updated = cms::update_series(&concept_slug, SeriesUpdateInput { title, summary, tags })
                .await
                .map_err(format_cms_error)?
                .ok_or_else(|| format!("Series `{concept_slug}` not found."))?;
            serde_json::to_value(updated).map_err(|e| e.to_string())
        }
        "save_page_draft" => {
            #[derive(Deserialize)]
            struct Args {
                concept_slug: String,
                page_slug: String,
                #[serde(default)]
                page_title: Option<String>,
                #[serde(default)]
                page_summary: Option<String>,
                #[serde(default)]
                blocks: Vec<BlockInput>,
                #[serde(default)]
                note: Option<String>,
                #[serde(default)]
                publish: bool,
            }
            let Args {
                concept_slug,
                page_slug,
                page_title,
                page_summary,
                blocks,
                note,
                publish,
            } = serde_json::from_value(args).map_err(|e| format!("Invalid arguments: {e}"))?;
            let saved = cms::save_page(
                &concept_slug,
                &page_slug,
                PageUpdateInput {
                    page_title,
                    page_summary,
                    blocks,
                    note,
                    publish,
                },
                "mcp",
            )
            .await
            .map_err(format_cms_error)?
            .ok_or_else(|| format!("Page `{concept_slug}/{page_slug}` not found."))?;
            serde_json::to_value(saved).map_err(|e| e.to_string())
        }
        "publish_page" => {
            #[derive(Deserialize)]
            struct Args {
                concept_slug: String,
                page_slug: String,
                #[serde(default)]
                note: Option<String>,
            }
            let Args {
                concept_slug,
                page_slug,
                note,
            } = serde_json::from_value(args).map_err(|e| format!("Invalid arguments: {e}"))?;
            let published = cms::publish_page(&concept_slug, &page_slug, "mcp", note)
                .await
                .map_err(|e| e.to_string())?
                .ok_or_else(|| format!("Page `{concept_slug}/{page_slug}` not found."))?;
            serde_json::to_value(published).map_err(|e| e.to_string())
        }
        "discard_page_draft" => {
            #[derive(Deserialize)]
            struct Args {
                concept_slug: String,
                page_slug: String,
                #[serde(default)]
                note: Option<String>,
            }
            let Args {
                concept_slug,
                page_slug,
                note,
            } = serde_json::from_value(args).map_err(|e| format!("Invalid arguments: {e}"))?;
            let updated = cms::discard_draft(&concept_slug, &page_slug, "mcp", note)
                .await
                .map_err(|e| e.to_string())?
                .ok_or_else(|| format!("Page `{concept_slug}/{page_slug}` not found."))?;
            serde_json::to_value(updated).map_err(|e| e.to_string())
        }
        "list_revisions" => {
            #[derive(Deserialize)]
            struct Args {
                concept_slug: String,
                page_slug: String,
            }
            let Args {
                concept_slug,
                page_slug,
            } = serde_json::from_value(args).map_err(|e| format!("Invalid arguments: {e}"))?;
            let page = cms::load_editable_page(&concept_slug, &page_slug)
                .await
                .map_err(|e| e.to_string())?
                .ok_or_else(|| format!("Page `{concept_slug}/{page_slug}` not found."))?;
            serde_json::to_value(page.revisions).map_err(|e| e.to_string())
        }
        "restore_revision" => {
            #[derive(Deserialize)]
            struct Args {
                concept_slug: String,
                page_slug: String,
                revision_id: i64,
                #[serde(default)]
                publish: bool,
                #[serde(default)]
                note: Option<String>,
            }
            let Args {
                concept_slug,
                page_slug,
                revision_id,
                publish,
                note,
            } = serde_json::from_value(args).map_err(|e| format!("Invalid arguments: {e}"))?;
            let restored = cms::restore_revision(&concept_slug, &page_slug, revision_id, publish, "mcp", note)
                .await
                .map_err(format_cms_error)?
                .ok_or_else(|| format!("Revision #{revision_id} on `{concept_slug}/{page_slug}` not found."))?;
            serde_json::to_value(restored).map_err(|e| e.to_string())
        }
        "search_prose" => {
            #[derive(Deserialize)]
            struct Args {
                query: String,
                #[serde(default = "default_limit")]
                limit: usize,
            }
            let Args { query, limit } = serde_json::from_value(args).map_err(|e| format!("Invalid arguments: {e}"))?;
            let hits = cms::search_prose(&query, limit).await.map_err(|e| e.to_string())?;
            serde_json::to_value(hits).map_err(|e| e.to_string())
        }
        "set_series_visibility" => {
            #[derive(Deserialize)]
            struct Args {
                concept_slug: String,
                visible: bool,
            }
            let Args { concept_slug, visible } =
                serde_json::from_value(args).map_err(|e| format!("Invalid arguments: {e}"))?;
            let flag = feature::find(&features::topic_flag_name(&concept_slug))
                .ok_or_else(|| format!("No feature flag exists for series `{concept_slug}`."))?;

            if visible {
                feature::activate(flag).await.map_err(|e| e.to_string())?;
            } else {
                feature::deactivate(flag).await.map_err(|e| e.to_string())?;
            }

            Ok(json!({
                "concept_slug": concept_slug,
                "visible": visible
            }))
        }
        unknown => Err(format!("Unknown tool: {unknown}")),
    }
}

fn default_limit() -> usize {
    30
}

fn format_cms_error(error: CmsError) -> String {
    match error {
        CmsError::Validation(message) => message,
        CmsError::Framework(err) => err.to_string(),
    }
}

fn tool_definitions() -> Value {
    json!([
        {
            "name": "list_series",
            "description": "List all concept series, their tags, production visibility, and sub-pages with draft status.",
            "inputSchema": {
                "type": "object",
                "properties": {}
            }
        },
        {
            "name": "get_page",
            "description": "Read a sub-page's series metadata, page metadata, ordered Markdown text blocks (published and draft, plus allowed {{slot}} names), and revision history.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "concept_slug": { "type": "string", "description": "Series slug, e.g. 'normal-distributions-in-nature'." },
                    "page_slug": { "type": "string", "description": "Sub-page slug, e.g. 'genetics'." }
                },
                "required": ["concept_slug", "page_slug"]
            }
        },
        {
            "name": "update_series",
            "description": "Update a series's title, summary, and kebab-case tags.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "concept_slug": { "type": "string" },
                    "title": { "type": "string" },
                    "summary": { "type": "string" },
                    "tags": { "type": "array", "items": { "type": "string" } }
                },
                "required": ["concept_slug", "title", "summary"]
            }
        },
        {
            "name": "save_page_draft",
            "description": "Save edits to one or more Markdown text blocks (and optional page title/summary) as an unpublished draft, or publish immediately when publish=true. Validates {{slot}} placeholders and records a revision.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "concept_slug": { "type": "string" },
                    "page_slug": { "type": "string" },
                    "page_title": { "type": "string", "description": "Heading override for this sub-page. Omit to keep it; pass an empty string to clear it and fall back to the series title." },
                    "page_summary": { "type": "string", "description": "Intro override for this sub-page. Omit to keep it; pass an empty string to clear it and fall back to the series summary." },
                    "note": { "type": "string", "description": "Short summary of what changed for the revision log." },
                    "publish": { "type": "boolean", "description": "Set true to publish immediately instead of saving a draft." },
                    "blocks": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "block_key": { "type": "string", "description": "Block key, e.g. 'step-1'." },
                                "position": { "type": "integer" },
                                "label": { "type": "string" },
                                "title": { "type": "string" },
                                "body": { "type": "string", "description": "Markdown with optional $math$, [@citation], and {{slot}} tokens." },
                                "slots": { "type": "array", "items": { "type": "string" } }
                            },
                            "required": ["block_key", "label", "title", "body"]
                        }
                    }
                },
                "required": ["concept_slug", "page_slug", "blocks"]
            }
        },
        {
            "name": "publish_page",
            "description": "Promote a page's pending draft edits to live published content and record a publish revision.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "concept_slug": { "type": "string" },
                    "page_slug": { "type": "string" },
                    "note": { "type": "string" }
                },
                "required": ["concept_slug", "page_slug"]
            }
        },
        {
            "name": "discard_page_draft",
            "description": "Discard unpublished draft edits on a page and keep its currently published prose.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "concept_slug": { "type": "string" },
                    "page_slug": { "type": "string" },
                    "note": { "type": "string" }
                },
                "required": ["concept_slug", "page_slug"]
            }
        },
        {
            "name": "list_revisions",
            "description": "List recorded revisions (with snapshots, source, action, and notes) for a page.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "concept_slug": { "type": "string" },
                    "page_slug": { "type": "string" }
                },
                "required": ["concept_slug", "page_slug"]
            }
        },
        {
            "name": "restore_revision",
            "description": "Restore a previous revision snapshot into draft (or publish immediately with publish=true).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "concept_slug": { "type": "string" },
                    "page_slug": { "type": "string" },
                    "revision_id": { "type": "integer" },
                    "publish": { "type": "boolean" },
                    "note": { "type": "string" }
                },
                "required": ["concept_slug", "page_slug", "revision_id"]
            }
        },
        {
            "name": "search_prose",
            "description": "Search across all series titles/summaries and published + draft content blocks.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": { "type": "string" },
                    "limit": { "type": "integer" }
                },
                "required": ["query"]
            }
        },
        {
            "name": "set_series_visibility",
            "description": "Enable or hide a concept series via its feature flag.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "concept_slug": { "type": "string" },
                    "visible": { "type": "boolean" }
                },
                "required": ["concept_slug", "visible"]
            }
        }
    ])
}
