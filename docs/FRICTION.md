# Laravel Rust friction log

A running log of rough edges found while building gauss.fyi on Laravel Rust (`laravel-rust` 0.3.0, Laravel CLI 0.5.2). Each entry records what happened and the workaround.

## Setup

- **CLI name collision with Herd.** The installer puts `laravel` in `~/.laravel/bin` and edits the shell profile. Herd's PHP installer also provides `laravel` and appears first on this machine's `PATH`. The installer warns about this, and `installation.md` documents the fix. The new CLI also creates PHP apps (`laravel new --php`), so it can replace the Herd binary, but the default leaves two binaries competing for one name. Workaround: install with `LARAVEL_CLI_UNMANAGED_INSTALL=<dir> LARAVEL_CLI_NO_MODIFY_PATH=1` and call the binary by path.
- **Docs assume rustup.** `installation.md` installs Rust with rustup. A Homebrew `rust` toolchain meets the 1.99 requirement and builds the app, but it cannot add targets such as `wasm32-unknown-unknown`. This does not affect a plain Laravel Rust app. It affects any app that also builds WASM.
- **Herd re-prepends its directory.** Herd injects `export PATH=".../Herd/bin/":$PATH` into `~/.zshrc` after any user `PATH` setup, so moving the Laravel CLI's directory ahead of Herd in a sourced file is not enough. On this machine, a wrapper in `~/.bin` and a final `PATH` line at the end of `zshrc` resolve it. This is a Herd behavior, but every Herd user who installs the Laravel CLI will meet it.
- **`laravel new` does not retry downloads.** Two runs in a row failed on GitHub 504s while fetching the starter tarball. The error was clear, but the CLI does not retry.
- **`laravel new` without a TTY prints JSON.** With stdin closed, `laravel new probe --rust` prints `{"success":true,...}` and nothing else. That suits scripts. It also hides the build output, so a failure would be hard to diagnose.

## Docs and starter

- **Version drift in the docs.** The starter depends on `laravel-rust = "0.3"`, but `database.md` still shows `laravel-rust = { version = "0.1", ... }` in its feature example.
- **The docs-path script is `.mjs`.** The skill runs `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs`. There is no `docs-path.sh`.
- **`AGENTS.md` says "SQL migrations".** The starter's migrations are Rust files (`database/migrations/*.rs`) compiled in through `build.rs`, and the `database-and-models` skill describes them that way.
- **Default features include `redis` and `sqs`.** The starter enables `["database-postgres", "redis", "sqs"]`. Switching to SQLite means deciding about the other two as well. The docs only mention replacing `database-postgres`.
- **Each test borrows a SQLite file.** With SQLite, `refresh_database()` writes numbered copies such as `storage/app/database_1.sqlite` next to the real database. The starter's `storage/app/.gitignore` already ignores them, but `testing.md` describes the copies only for PostgreSQL and MySQL.

## Frontend and WASM

- **Module workers fail in dev.** `laravel dev` serves pages from `127.0.0.1:8000` and Vite serves scripts from `localhost:5173`. Vite's standard `new Worker(new URL('./x.ts', import.meta.url), { type: 'module' })` throws `SecurityError: Failed to construct 'Worker'` because the worker script is cross-origin. Production is unaffected, since built assets share the app's origin. Workaround: `resources/js/lib/worker.ts` starts the worker from a same-origin blob module that imports the Vite URL. Neither the Inertia docs nor `inertia.md` mention it.
- **WASM assets need no configuration.** A `?url` import of the `.wasm` file works in dev and production with the starter's Vite Plus config. The `@/` alias from `tsconfig.json` also resolves in Vite without an `alias` entry.
- **Vite's watcher stalled once.** During the first `laravel dev` session, Vite kept serving an old transform of a page after it was edited, and `touch` produced no HMR update. Restarting `laravel dev` fixed it, and it did not recur. The cause is unknown. It may involve wasm-pack rewriting `resources/js/wasm/` while Vite was starting.
- **`laravel dev` is `npm run dev`.** The CLI runs the app's `dev` npm script, so npm `pre` scripts and extra `concurrently` processes work. Adding a WASM build and watcher needed no framework changes.

## Models, validation, and testing

- **`InputValue` lives in `laravel::validation`.** `validation.md` describes custom rules receiving an `InputValue`, but not where to import it. It is not in `laravel::http`. It is re-exported as `laravel::validation::InputValue`.
- **Data migrations can use models.** The docs say required reference data belongs in a migration but show no example. Calling `create!(Concept { .. })` inside `migrate` works, runs in the migration's transaction, and runs again for each test database copy, so tests see the row without seeding.
- **Data migrations that use models break later.** Adding a `simulations` column to `Concept` broke every fresh database. The 2026-12-10 data migration's `create!(Concept { .. })` runs before the column exists, and its `returning` clause lists every field the model has now. The data migrations now write through `db::table(..).insert(values! { .. })` and `.update(values! { .. })`, which name only their own columns. The docs should warn against models in data migrations, or the model macros could limit `returning` to the columns being written.
- **`assert_inertia().component(..)` checks the page file.** It fails when `resources/js/pages/<Component>.tsx` is missing. A loop over every `Concept` row therefore catches a catalog entry whose page was never written. This was the most useful testing feature so far.
- **A dynamic component name works.** `inertia::render(concept.component.clone(), ...)` takes a `String`, so one handler can render a different page per row.

## Deployment

These come from the infra session deploying to Forge (homelab staging, then `apps`).

- **Client IP behind several proxies is undocumented.** The kernel takes the nearest untrusted hop from the right of `X-Forwarded-For` (`laravel-rust-http`'s `proxies.rs`). So production works with only loopback trusted: Cloudflare, then cloudflared on 127.0.0.1, then nginx on 127.0.0.1, then the binary, which resolves the real client. `deployment.md`'s "Behind a load balancer" section should say this. Finding it meant reading the source.
- **Trusted proxies are code, not config.** `middleware.trust_proxies([...])` takes a list in `src/app.rs`. Staging sits behind a LAN reverse proxy (192.168.1.103), so every client there resolved to that address and shared one throttle bucket. The app now reads extra entries from `TRUSTED_PROXIES` (comma-separated) through a `Proxies` config section, on top of loopback. A malformed entry stops startup with a clear message (`` `not-an-ip` isn't an IP address or network ``), which is good. A built-in `TRUSTED_PROXIES` variable would remove the need for app code.
- **`serve` and the bare binary are the same.** `--help` lists `serve`, while `deployment.md` says to run the binary with no arguments. They start the same server, and `serve` only adds `--host` and `--port` overrides for the server configuration. The docs never mention `serve`.
- **No zero-downtime restart.** On SIGTERM the old process drains and exits, and then the new one binds. Each deploy has a gap of about a second plus the drain. That's acceptable at this scale. Socket handoff or `SO_REUSEPORT` support would close it.
- **`storage/` layout is undocumented.** `deployment.md` says `storage/` must be writable and persistent, but not which subdirectories the framework expects. The deploy pre-creates `app/public`, `app/private`, `framework/sessions`, and `logs`, found by grepping the crate.
- **Forge's `.env` location breaks release layouts.** Forge writes the site's `.env` to the parent of its web directory. With a release layout (`current/public`), that parent is inside one release, and Forge's `.env` writes fail with a misleading "wait 60 seconds" 422. The fix is to keep the web directory at `/public` and have nginx proxy every path to the binary. This is a Forge issue, not a framework one, but every self-hosted Laravel Rust app on Forge will hit it.
- **Forge's Laravel nginx template assumes PHP.** It sends `*.php` to PHP-FPM and serves `favicon.ico` and `robots.txt` through exact-match locations, which outrank `location /`. The binary never sees those paths unless those blocks are removed from the template. With them removed, the bundle's own `favicon.ico` and `robots.txt` are served. This is also Forge, not the framework.
- **`key:generate --show` needs nothing.** It runs from the bare bundle with no `.env` and no database, which made generating and vaulting production keys simple.
- **The release build did not wait for CI.** With separate workflows, a commit that failed `cargo fmt --check` still published a deploy bundle, and push-to-deploy installed it. The release job now lives in `ci.yml` with `needs: [rust, frontend]`. Separate workflows joined by `workflow_run` were not an option, because `workflow_run` only fires for workflow files on the default branch, which did not have them yet. This one is a CI design issue, not a framework issue.
