# Laravel Rust friction log

A running log of rough edges found while building Stats Lab on Laravel Rust (`laravel-rust` 0.3.0, Laravel CLI 0.5.2). Each entry records what happened and the workaround.

## Setup

- **CLI name collision with Herd.** The installer puts `laravel` in `~/.laravel/bin` and edits the shell profile. Herd's PHP installer also provides `laravel` and appears first on this machine's `PATH`. The installer warns about this, and `installation.md` documents the fix. The new CLI also creates PHP apps (`laravel new --php`), so it can replace the Herd binary, but the default leaves two binaries competing for one name. Workaround: install with `LARAVEL_CLI_UNMANAGED_INSTALL=<dir> LARAVEL_CLI_NO_MODIFY_PATH=1` and call the binary by path.
- **Docs assume rustup.** `installation.md` installs Rust with rustup. A Homebrew `rust` toolchain meets the 1.99 requirement and builds the app, but it cannot add targets such as `wasm32-unknown-unknown`. This does not affect a plain Laravel Rust app. It affects any app that also builds WASM.
- **`laravel new` without a TTY prints JSON.** With stdin closed, `laravel new probe --rust` prints `{"success":true,...}` and nothing else. That suits scripts. It also hides the build output, so a failure would be hard to diagnose.

## Docs and starter

- **Version drift in the docs.** The starter depends on `laravel-rust = "0.3"`, but `database.md` still shows `laravel-rust = { version = "0.1", ... }` in its feature example.
- **The docs-path script is `.mjs`.** The skill runs `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs`. There is no `docs-path.sh`.
- **`AGENTS.md` says "SQL migrations".** The starter's migrations are Rust files (`database/migrations/*.rs`) compiled in through `build.rs`, and the `database-and-models` skill describes them that way.
- **Default features include `redis` and `sqs`.** The starter enables `["database-postgres", "redis", "sqs"]`. Switching to SQLite means deciding about the other two as well. The docs only mention replacing `database-postgres`.
