# Database CMS & Built-in MCP Server

Prose for concept series and sub-pages lives in Postgres so copy edits, drafts, revisions, and visibility changes take effect immediately without rebuilding Rust or JavaScript. Interactive visualizations, WASM compute, and step controls remain in code.

## Data Model

- **`concepts`** — Series metadata (`slug`, `title`, `summary`, `tags`, `position`, `simulations`, `component`). Visibility in production is controlled by database-backed feature flags (`topic:<slug>`).
- **`concept_pages`** — Sub-pages inside a series (e.g., `normal-distributions-in-nature/genetics`), storing optional page-level `title` / `summary` overrides, `draft_title` / `draft_summary`, `has_draft`, and `published_at`.
- **`content_blocks`** — Ordered Markdown text blocks (`step-1`, `step-2`, ...) belonging to a `concept_page`, with published columns (`label`, `title`, `body`), draft columns (`draft_label`, `draft_title`, `draft_body`, `has_draft`), and an allowed `slots` list (`Vec<String>`) validated on every save.
- **`content_revisions`** — Append-only snapshots recording `action` (`save_draft`, `publish`, `discard_draft`, `restore`), `source` (`web`, `mcp`, `cli`), optional `note`, and a full JSON snapshot of the page and its blocks.

## Markdown & Live Slot Syntax

Stored prose is **Markdown** (never raw HTML), rendered safely to React elements in `resources/js/components/concept/Prose.tsx`:

- Inline math: `$x + y$`
- Display math (standalone paragraph): `$$...$$`
- Citations: `[@yengo2022]` (automatically populates the step's Sources list)
- Links: `[label](/concepts/...)` (Inertia navigation) or `[label](https://...)`
- Emphasis & code: `**bold**`, `*italic*`, `` `code` ``
- Live quantities from React/WASM state: `{{variants}}`, `{{height}}`, `{{formula}}` (standalone `{{slot}}` paragraphs render custom block components such as equations or tables)

When a block declares allowed `slots`, saving an unknown `{{slot}}` is rejected by both `/admin` and `/mcp`.

## Authentication (`CMS_ADMIN_TOKEN`)

Both `/admin` and `POST /mcp` share a single secret token set via `CMS_ADMIN_TOKEN` in `.env` (managed via Ansible Vault on staging and production). When `CMS_ADMIN_TOKEN` is unset or empty, both surfaces reject every request.

- **Web editor (`/admin`):** Sign in at `/admin/login` with `CMS_ADMIN_TOKEN`. Authenticated sessions can preview unpublished drafts on any page (including hidden series) by appending `?draft=1`.
- **MCP endpoint (`POST /mcp`):** Stateless Streamable HTTP JSON-RPC 2.0 endpoint authenticated via `Authorization: Bearer <CMS_ADMIN_TOKEN>`.

### MCP Client Configuration Example

```json
{
  "mcpServers": {
    "gauss-cms": {
      "url": "https://gauss.fyi/mcp",
      "headers": {
        "Authorization": "Bearer ${CMS_ADMIN_TOKEN}"
      }
    }
  }
}
```

### Available MCP Tools

- `list_series` — List all series, tags, visibility flags, and sub-pages with draft counts
- `get_page` — Fetch series metadata, page metadata, ordered blocks (published + draft + allowed `slots`), and revision history
- `update_series` — Update a series's title, summary, and tags
- `save_page_draft` — Save edits to one or more blocks (and optional page overrides) as a draft, or publish immediately (`publish: true`)
- `publish_page` — Promote pending drafts on a page live
- `discard_page_draft` — Discard unpublished draft edits
- `list_revisions` — List recorded revisions for a page
- `restore_revision` — Restore a previous revision snapshot into draft (or publish immediately)
- `search_prose` — Search across all published and draft text blocks, titles, and summaries
- `set_series_visibility` — Toggle a series's feature flag
