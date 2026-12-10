# gauss.fyi design

gauss.fyi teaches statistical concepts through interaction. A reader changes a data-generating process and watches the result change. Every page explains the mechanism behind what the reader sees.

This document covers the architecture, the WASM boundary, frontend conventions, the data model, and open questions. It was written after reading the scaffolded app's `AGENTS.md`, its eight skills in `.agents/skills/`, and the bundled docs for `laravel-rust` 0.3.0 (located with `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs`).

## Scope

In scope for v1:

- A concept index and concept pages, with metadata in PostgreSQL.
- Shareable explorations saved to the server and restored by a short URL.
- Milestone 1: "Where normal distributions come from: additive processes."

Out of scope for v1:

- Server-side computation. All statistics run in the browser through WASM.
- Accounts and authentication.
- Estimation tools for the reader's own data.

## Architecture

```
Browser                                              Server (Laravel Rust)
┌──────────────────────────────────────────────┐     ┌─────────────────────────┐
│ Inertia page (React)                         │     │ routes/web.rs           │
│   controls ── state ──┬─ main thread WASM    │◀────│ handlers/concepts.rs    │
│                       │   pdf_grid, moments  │ GET │ handlers/explorations.rs│
│                       └─ Web Worker          │     │ models/{concept,        │
│                           simulate_additive  │     │   exploration}.rs       │
│                           (chunks, transfer) │────▶│ PostgreSQL              │
│   Canvas histogram + SVG density + KaTeX     │POST │                         │
└──────────────────────────────────────────────┘     └─────────────────────────┘
```

The server renders pages and stores explorations. It never computes statistics in v1. Every interaction after page load runs locally: slider changes call WASM on the main thread or post a message to the worker.

### Repository layout

The Laravel app is the root package and also a Cargo workspace.

```
/
├─ Cargo.toml              [package] (lib name `app`) + [workspace]
├─ .cargo/config.toml      starter's shared build-dir (also used by the wasm build)
├─ crates/
│  ├─ stats-core/          pure Rust: statrs, rand, rand_pcg, rand_distr. No I/O, no wasm deps.
│  └─ stats-wasm/          wasm-bindgen wrapper (crate-type = ["cdylib", "rlib"])
├─ src/                    Laravel app (handlers, models, routes)
├─ database/migrations/    Rust migrations
├─ resources/js/
│  ├─ wasm/                wasm-pack output (gitignored)
│  ├─ workers/             Web Workers and their message protocol
│  ├─ lib/stats.ts         the one module that loads WASM on the main thread
│  ├─ components/viz/      plot primitives
│  ├─ components/math/     KaTeX wrappers
│  ├─ components/controls/ labeled sliders, segmented controls, playback, seed, share
│  ├─ hooks/               useStats, useSimulation, usePrefersReducedMotion, useColorScheme
│  ├─ layouts/             ConceptLayout
│  └─ pages/Concepts/      Index.tsx and one page per concept
└─ docs/                   DESIGN.md, FRICTION.md
```

Workspace settings in the root `Cargo.toml`:

```toml
[workspace]
members = ["crates/*"]
default-members = [".", "crates/*"]
```

`default-members` makes plain `cargo test` and `cargo clippy --all-targets` cover the crates as well as the app. Without it, Cargo runs only the root package. `stats-wasm` builds natively as an `rlib`, so its thin wrapper functions are tested by `cargo test` without a browser.

The app does not depend on `stats-core` yet. Adding `stats-core = { path = "crates/stats-core" }` to the root package later lets a queued job precompute results natively (for example, cached MCMC draws).

## Toolchain

| Tool | Requirement | Source on this machine |
| --- | --- | --- |
| Rust | 1.99+ with the `wasm32-unknown-unknown` target | rustup (Homebrew, keg-only), stable 1.100.1. `~/System` puts it ahead of Homebrew `rust`, which stays installed for phit. |
| Laravel CLI | `~/.laravel/bin/laravel` | Installed by `~/System` without editing the shell profile |
| `laravel` command | | `~/System`'s `config/bin/laravel` wrapper. It runs the Laravel CLI inside a Laravel Rust app and for `laravel new --rust` or `--go`, and Herd's PHP installer otherwise. `LARAVEL_CLI=rust` or `php` forces one. |
| wasm-pack | 0.15.x | Homebrew 0.15.1 |
| wasm-bindgen CLI | Must equal the `wasm-bindgen` crate version | Homebrew 0.2.130. The crate is pinned to `=0.2.130`. |
| wasm-opt (binaryen) | Optional, for release size | Homebrew binaryen 134 |
| Node | 22.18+ | 22.23.5 |

The Cargo package is named `gauss`, because Cargo package names cannot contain dots. The library is `app`, as the framework requires.

## stats-core

`stats-core` is a plain library with no I/O, no framework, and no `unsafe` (`#![forbid(unsafe_code)]`).

### Dependencies

```toml
statrs     = { version = "0.19", default-features = false, features = ["std", "rand"] }
rand       = { version = "0.10", default-features = false, features = ["std"] }
rand_pcg   = "0.10"
rand_distr = { version = "0.6", default-features = false, features = ["std"] }
```

statrs 0.19 depends on rand 0.10, so the same RNG type drives both crates. With default features off, the tree contains no `getrandom`, which I checked with `cargo tree -i getrandom`. That also removes `nalgebra`. No JS entropy backend is needed because every seed comes from JS. If a later dependency pulls in `getrandom` 0.4, the fix is its `wasm_js` feature plus `--cfg getrandom_backend="wasm_js"` in the wasm build's `RUSTFLAGS`. The scaffold step adds a check that fails if `getrandom` appears.

### Modules

- `rng`: builds a `Pcg64Mcg` from `(seed, draw_index)` by mixing both through SplitMix64. Each draw has its own generator.
- `shocks`: `ShockKind` (uniform, exponential, bimodal), with analytic moments (mean, standard deviation, skewness), a density, and a sampler.
- `additive`: simulation of sums of `k` shocks.
- `density`: `Dist` (normal now; Student-t and others later) and `pdf_grid`.
- `population`: `BinnedPopulation`, a histogram on equal-width bins, and the averages of samples drawn from it.
- `regression`: `Regression`, samples simulated from a normal linear model, and `least_squares` for one or two predictors.
- `marginal`: a simulated treatment study, logistic regression, and the marginal quantities computed from the fit.

### Binned populations

The sampling-distribution page lets the reader draw a population, so the engine takes the population as data: weights on equal-width bins from `lo` to `hi`. One observation picks a bin by its weight and then a uniform point within the bin. Published bracket counts (ACS tables, a weighted NHANES histogram) fit the same form once each bracket's count is spread evenly over the bins it covers.

- Mean, SD, and skewness come from the table in closed form, since each bin is a uniform distribution on its width.
- Each observation consumes two uniforms from the draw's `DrawRng`: one for the bin and one for the position. A sample of `n + 1` therefore extends the sample of `n`, and chunking never changes a result.
- The average of `n` observations has mean μ, SD σ/√n, skewness γ/√n, and excess kurtosis κ/n. All four come from the table's cumulants.
- `simulate_stats` returns each sample's mean and standard deviation (`n − 1` in the denominator), for confidence intervals.

`stats-wasm` exposes `population_moments`, `simulate_sample_means`, `simulate_sample_stats`, and `draw_sample`. Each takes `(lo, hi, weights)`, with the weights as a `Float64Array`. `simulate_sample_stats` returns one array of `2 × count` numbers, the means and then the standard deviations. `quantile_grid` returns normal and Student t quantiles. The t quantiles start from statrs's inverse and take Newton steps on its distribution function, because the inverse alone loses digits at large degrees of freedom. The worker's run request carries a `source` that is an additive process, sample means, or sample t statistics, and `useDraws` streams any of them. A t statistic, (x̄ − μ)/(s/√n), is one number per sample, and an interval x̄ ± c·s/√n contains μ exactly when |t| ≤ c. The page counts coverage for any multiplier from that one stream.

### Linear regression

The regression page simulates from the model it teaches, `Y = β₀ + β₁·x + β₂·g + sd(x)·Z`, and fits ordinary least squares to simulated and real data.

- A sample is keyed by `(seed, sample_index)`. Each observation consumes two uniforms from the sample's `DrawRng`: one for `x`, which is normal, and one for the noise. A sample of `n + 1` extends the sample of `n`. Changing a coefficient moves the same points, so a reader who drags the line sees the points follow it.
- With `groups`, observations alternate between `g = 0` and `g = 1`. Every sample then holds both groups, and the two-predictor fit is always unique.
- `spread_growth` breaks the equal-spread assumption on purpose: `sd(x) = σ·exp(growth·(x − x̄))`. It is 0 everywhere except the page's assumptions step.
- `least_squares` centers every column on its mean and makes the second predictor orthogonal to the first (a Gram–Schmidt step), so no matrix of cross-products is inverted. Native tests compare it with R's `lm` to ten digits, and with `x` shifted by ten million to eight.
- The slope estimate's SD across samples is `σ / (x_sd·√(n − p − 2))` for `p` predictors when `x` is normal. A native test checks the formula against 20,000 simulated fits.

`stats-wasm` exposes `regression_sample`, `regression_fits`, `regression_slope_sd`, and `least_squares`. The process crosses as seven numbers and a flag. `regression_sample` returns a `#[wasm_bindgen]` struct with one typed-array getter per column, and the page frees it after copying the columns. `regression_fits` returns four numbers per sample in one flat array. The worker's `regression-slopes` source streams the slope column of those fits.

The real data, Nancy Howell's records of 544 !Kung San people from the `rethinking` R package, live in `resources/js/lib/howell.ts`. The page uses the 352 adults: height in cm on weight in kg, with sex as the second predictor. It computes every statistic it shows from those rows through `least_squares`.

`kernel_density` in `density` estimates the distribution of heights within a band of weights, with a normal kernel and the bandwidth of R's `bw.nrd0`. A native test compares it with R.

### Marginalization study

The marginalization page needs a data set with several columns, a fitted model, and quantities computed from the fit. `marginal` holds all of it:

- **Data.** Each person has an age in whole years, a sex, a randomized treatment, and a binary outcome from a logistic model with a treatment × age term. Person `i` has their own `DrawRng` keyed by `(seed, i)` and consumes four uniforms in a fixed order. A larger study extends a smaller one, and changing a coefficient keeps everyone's covariates.
- **Exact truth.** Ages follow a normal curve cut to whole years from 20 to 85, so the covariate distribution is a finite table. The true marginal risks are exact sums over ages and sexes, with no simulation error.
- **Fit.** `fit_logistic` is logistic regression by iteratively reweighted least squares on any design matrix, solved by Cholesky factorization. It is tested against `glm` in R.
- **Marginal quantities.** `predict` gives each person's risk with treatment set to 0 and to 1. `marginal` averages them, with optional weights. `age_weights` gives the weights that standardize to a population with another mean age.
- **Replicates.** `bootstrap` and `resimulate` return five numbers per replicate. Replicate `r` depends only on its inputs, `r`, and the seed, so chunks line up.

`stats-wasm` passes the data as four columns end to end in one `Float64Array`, instead of the struct with getters proposed under [Later concepts](#later-concepts). Flat arrays need no `free()` calls in JS. The page computes on the main thread: a study of 1,000 people fits in well under a millisecond, and the 2,000 replicates run in short chunks between frames.

### Per-draw generators

Giving each draw its own generator, keyed by `(seed, draw_index)`, buys three properties that the page depends on:

- **Chunk invariance.** Draws 0 to 9,999 are identical whether the worker computes them in one chunk or ten. The streaming chunk size is a performance setting and does not change results.
- **Inspectable draws.** The "one draw" panel recomputes the shocks of draw `i` on its own, without replaying draws 0 to `i − 1`.
- **Nested sums.** Draw `i` generates its shocks in sequence, so the sum for `k + 1` equals the sum for `k` plus one more shock. Moving the `k` slider extends the same underlying randomness.

Each shock consumes the same two uniforms in every shock kind, and the sampler maps them through an inverse CDF. Switching from uniform to exponential shocks therefore transforms the same random numbers. The reader sees the shape change, not a fresh sample.

### Shock kinds

| Kind | Definition | Mean | SD | Skewness |
| --- | --- | --- | --- | --- |
| Uniform | U(0, 1) | 1/2 | 1/√12 | 0 |
| Exponential (skewed) | Exp(rate 1) | 1 | 1 | 2 |
| Bimodal | ½ N(−1, 0.3²) + ½ N(1, 0.3²) | 0 | √(1 + 0.3²) | 0 |

The sum of `k` shocks has mean `kμ` and standard deviation `σ√k`. The page overlays N(kμ, kσ²) on the histogram of sums. The exponential case makes the slow fade of skewness (2/√k) visible, which is the main teaching point of the page.

## WASM boundary

`stats-wasm` is the only crate that knows about JavaScript. Every exported function is a batch call. No export is called once per point. The file carries teaching comments that explain what crosses the boundary and what it costs.

### Exports

```rust
#[wasm_bindgen]
pub enum ShockKind { Uniform = 0, Exponential = 1, Bimodal = 2 }

#[wasm_bindgen]
pub enum DistKind { Normal = 0 }            // StudentT, Beta, ... later

/// Crate version, for the hello-world page and cache-busting checks.
pub fn version() -> String;

/// [mean, sd, skewness] of a single shock.
pub fn shock_moments(kind: ShockKind) -> Vec<f64>;

/// Density of a single shock at each x.
pub fn shock_pdf_grid(kind: ShockKind, xs: &[f64]) -> Vec<f64>;

/// Density of `dist` with `params` at each x. Normal takes [mean, sd].
pub fn pdf_grid(dist: DistKind, params: &[f64], xs: &[f64]) -> Result<Vec<f64>, JsError>;

/// Sums for draws start .. start + count, each the sum of k shocks.
pub fn simulate_additive(kind: ShockKind, k: u32, start: u32, count: u32, seed: u32)
    -> Result<Vec<f64>, JsError>;

/// The k individual shocks of one draw, in the order they were added.
pub fn draw_shocks(kind: ShockKind, k: u32, draw_index: u32, seed: u32)
    -> Result<Vec<f64>, JsError>;
```

Type mapping across the boundary:

| Rust | JavaScript | Cost |
| --- | --- | --- |
| `&[f64]` argument | `Float64Array` | Copied into WASM memory |
| `Vec<f64>` return | `Float64Array` | Copied out of WASM memory into a JS-owned array |
| `u32` | `number` | None |
| `#[wasm_bindgen] enum` | `number`, with a generated TS enum | None |
| `Result<T, JsError>` | Return value, or a thrown `Error` | None on success |

Seeds are `u32`. A `u64` would arrive as a JS `BigInt`, which complicates the seed input and the saved state for no teaching benefit. Four billion seeds is enough.

Inputs are validated at the boundary (`k` in 1..=1000, `count` ≤ 1,000,000, finite parameters, positive SD). `stats-core` returns typed errors, and the wrapper turns them into `JsError`.

Returning `Vec<f64>` costs one copy per call. A chunk of 2,000 sums is 16 KB, so the copy is negligible. Zero-copy views into WASM memory are possible but break when memory grows, so they are not worth it here.

### Loading

`wasm-pack build --target web` emits an ES module with an `init` function and a `.wasm` file. Both the main thread and the worker load it the same explicit way:

```ts
import init, * as stats from '@/wasm/stats_wasm.js';
import wasmUrl from '@/wasm/stats_wasm_bg.wasm?url';

await init({ module_or_path: wasmUrl });
```

`?url` asks Vite for the asset's URL. Vite serves the file in dev and emits it with a content hash in production. This avoids the `vite-plugin-wasm` and top-level-await plugins. `resources/js/lib/stats.ts` is the only main-thread module that calls `init`. It caches the promise and exposes a typed `loadStats()`.

### Build pipeline

```jsonc
"build:wasm":     "wasm-pack build crates/stats-wasm --target web --release --no-pack --out-dir ../../resources/js/wasm",
"build:wasm:dev": "wasm-pack build crates/stats-wasm --target web --dev --no-pack --out-dir ../../resources/js/wasm",
"dev:wasm":       "nodemon --watch crates --ext rs,toml --delay 300ms --exec \"npm run build:wasm:dev\"",
"dev":            "concurrently ... server,queue,wasm,vite",
"build":          "npm run build:wasm && vp build",
"pretypes:check": "npm run build:wasm:dev",
"precheck":       "npm run build:wasm:dev"
```

- `--out-dir` is relative to the crate, so it climbs two levels to `resources/js/wasm`.
- `--no-pack` skips the generated `package.json`. The output is imported by path, not as an npm package.
- `laravel dev` runs the app's `dev` script, so adding a `wasm` process to it rebuilds WASM on edits in `crates/`. Vite then reloads the changed module. The scaffold step confirms that `laravel dev` runs `npm run dev`.
- `types:check` and `check` need the generated `.d.ts` files, so they build WASM first.
- CI's frontend job needs Rust, the wasm target, and wasm-pack. The Rust job needs nothing new.
- The `wasm-bindgen` crate is pinned with `=`, so a CLI binary of the same version on `PATH` is used instead of a download.

## Web Worker

Heavy simulation runs in `resources/js/workers/simulation.worker.ts`. Density evaluation runs on the main thread, where a 400-point `pdf_grid` call takes microseconds.

Vite gives the page the worker's URL through a `?worker&url` import, and `resources/js/lib/worker.ts` starts it:

```ts
import simulationWorkerUrl from '@/workers/simulation.worker?worker&url';

const worker = createModuleWorker(simulationWorkerUrl, 'simulation');
```

`worker.format` is `'es'` in `vite.config.ts`, so the worker imports the wasm-bindgen glue like any other module.

`createModuleWorker` exists because browsers only start a worker from a same-origin script. In dev, the page comes from the Rust server (`127.0.0.1:8000`) and Vite serves scripts from `localhost:5173`. Vite's usual `new Worker(new URL(...))` pattern fails there with a `SecurityError`, which the scaffold confirmed. The helper starts the worker from a one-line blob module that imports the real script, since module imports may cross origins. In production, the built worker is served from `/build/assets` on the app's own origin, and the helper uses its URL directly. Both paths were verified in headless Chrome.

### Message protocol

`resources/js/workers/protocol.ts` defines both directions as discriminated unions, shared by the page and the worker.

```ts
type ToWorker =
  | { type: 'run'; runId: number; shock: ShockKind; k: number; reps: number; seed: number; chunkSize: number }
  | { type: 'cancel'; runId: number };

type FromWorker =
  | { type: 'ready' }
  | { type: 'chunk'; runId: number; start: number; sums: Float64Array } // buffer transferred
  | { type: 'done'; runId: number }
  | { type: 'error'; runId: number; message: string };
```

- Each control change starts a new `runId`. The page drops chunks from older runs, and the worker stops producing them at its next chunk boundary.
- The worker yields between chunks (`await` on a resolved `MessageChannel` message), so a `cancel` arrives without waiting for the whole run.
- `sums.buffer` is transferred, not cloned.

### Streaming and playback

The worker computes ahead. Playback controls only how much of the computed buffer is revealed.

- **Play** reveals draws at a rate that grows with elapsed time, so the first draws are individually visible and the histogram fills within a few seconds.
- **Step** reveals one draw and shows its shocks in the "one draw" panel.
- **Reset** sets the revealed count to zero. The computed buffer is kept, since it depends only on the controls.
- With `prefers-reduced-motion: reduce`, play reveals all computed draws at once and the panel does not animate.

The page bins revealed sums in JS, adding only the newly revealed draws on each animation frame. The histogram range is fixed per configuration at kμ ± 4.5σ√k, so new draws never force a rebin. Binning is a view concern, so it stays out of the WASM API.

## Frontend conventions

### Concept pages

- Each concept has its own Inertia page in `resources/js/pages/Concepts/`. The `Concept` row stores its component name, for example `Concepts/AdditiveProcesses`.
- A test asserts that every concept's component file exists.
- Pages share `ConceptLayout`: title, summary, prerequisites, a narrative column, and the interactive figure.
- Each page owns a typed state object with a version number. It also exports `parseState(json: unknown): State`, which validates and clamps a saved state and falls back to defaults field by field. The server treats state as opaque JSON, so the page is the authority on its shape.
- Controls change state. State changes trigger recomputation. Animation reads state and never writes it.

### Plot primitives (`components/viz`)

- `PlotFrame` owns size (a `ResizeObserver`), margins, and D3 scales. It stacks a `<canvas>` under an `<svg>` with identical coordinates, so Canvas marks and SVG overlays share scales.
- `Axis` renders `d3-axis` into an SVG group.
- `DensityCurve` renders an SVG path with `d3-shape`'s `line`.
- `LiveHistogram` draws bin counts to Canvas, accounts for `devicePixelRatio`, and redraws in `requestAnimationFrame`.
- `ShockStrip` is the "one draw" panel. It shows `k` signed bars laid end to end, followed by their running total.

Colors come from CSS custom properties defined in `app.css`, with light and dark values. Canvas code reads them through `getComputedStyle` and redraws when the color scheme changes.

D3 is imported per module (`d3-scale`, `d3-axis`, `d3-shape`, `d3-array`), not as the `d3` bundle. React owns the DOM except inside elements that D3 renders into.

### Math (`components/math`)

- `Tex` renders a string with `katex.renderToString`, memoized on the string, in inline or display mode.
- `LiveTex` takes a template function of live values, for example `({ k, mu, sigma }) => ...`. Numbers are formatted to a fixed precision so the layout does not shift while a slider moves.

### Controls (`components/controls`)

- `Slider` is a native `<input type="range">` with a visible `<label>`, an `<output>`, and `aria-valuetext`. Native ranges get keyboard support for free.
- `SegmentedControl` is a radio group (`role="radiogroup"`) with arrow-key navigation.
- `PlaybackControls` has play/pause, step, and reset buttons with text labels, and Space toggles play while the figure has focus.
- `SeedInput` is a numeric input with a "New seed" button.
- `ShareButton` saves the exploration and copies the link. See [Explorations](#explorations).

All controls have visible focus styles and work in light and dark mode.

## Data model

PostgreSQL 17 (`features = ["database-postgres"]`), with migrations written with the schema builder. Development uses Herd's PostgreSQL. Production uses PostgreSQL on the `apps` Forge server (`flint`). The project started on SQLite and switched before any models existed, to match production.

### `concepts`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | integer key | |
| `slug` | string, unique | Route key: `#[model(route_key = "slug")]` |
| `title` | string | |
| `summary` | text | |
| `position` | integer | Index order. `order` is a reserved word in SQL. |
| `prerequisites` | JSON (`Json<Vec<String>>`) | Slugs of other concepts |
| `component` | string | Inertia page, for example `Concepts/AdditiveProcesses` |
| `created_at`, `updated_at` | timestamps | |

Prerequisites are a JSON list of slugs. A pivot table would add little while the catalog is a handful of rows.

The framework docs say that reference data the app needs before serving requests belongs in a migration (`seeding.md`, "Seeders you can run again"). Each new concept is therefore added by a forward migration that inserts its row. The alternative is an idempotent `concepts` seeder that upserts by slug and runs on each deploy. See [Open questions](#open-questions).

### `explorations`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | string(16) key | Random base-62 id from `str::random(10)`. Retried on a unique violation. |
| `concept_id` | foreign key | The input names the concept by slug, and the handler resolves it. |
| `state` | JSON | Opaque to the server |
| `seed` | big integer | A `u32`. PostgreSQL's `integer` is signed 32-bit, so it cannot hold every `u32`. |
| `created_at`, `updated_at` | timestamps | |

`str::random(10)` gives about 8 × 10¹⁷ possible ids. That is enough to make guessing impractical, and the URL stays short.

## Routes and handlers

| Method | Path | Handler | Renders |
| --- | --- | --- | --- |
| GET | `/` | `concepts::index` | `Concepts/Index` |
| GET | `/concepts/{concept}` | `concepts::show` | `concept.component` |
| POST | `/explorations` | `explorations::store` | Redirect to `/e/{id}` |
| GET | `/e/{exploration}` | `explorations::show` | `concept.component`, with an `exploration` prop |

Handlers follow the starter's resource conventions (`index`, `show`, `store`).

### Explorations

```rust
#[laravel::input]
#[validate(anyone)]
pub struct NewExploration {
    #[validate(required, exists(Concept::slug))]
    pub concept_slug: String,
    #[validate(required)]          // plus a custom rule: a JSON object of at most 8 KB
    pub state: serde_json::Value,
    #[validate(required)]
    pub seed: u32,
}
```

The share flow uses Inertia:

1. `ShareButton` calls `router.post('/explorations', { concept_slug, state, seed }, { preserveState: true, preserveScroll: true })`.
2. The handler stores the row and redirects to `/e/{id}`.
3. `/e/{id}` renders the same page component, so React state survives and the simulation does not restart. The address bar now holds the share URL.
4. The button copies `location.href` and shows "Link copied".

Opening `/e/{id}` cold renders the concept page with `exploration` set, and the page restores its state through `parseState`. Inertia's client sends the CSRF token, so no extra setup is needed.

Validation failures return through Inertia's error bag. They indicate a bug in the page, since the reader never types the state, so the button shows a generic error.

Saves are limited to 20 per minute per client with the framework's `Throttle` middleware, in its own bucket, because the endpoint is public and unauthenticated.

## Testing

- **stats-core:** densities against values from R (`dnorm`, `dexp`, and a hand-computed mixture). Analytic moments against large-sample estimates with a fixed seed. Determinism: the same seed gives the same output. Chunk invariance: one call for 10,000 draws equals ten calls of 1,000. Nesting: the shocks for `k` are a prefix of the shocks for `k + 1`.
- **stats-wasm:** native tests of argument validation and of the output length for each export.
- **Laravel:** feature tests for the concept index, a concept page (asserting the component and props), an unknown slug (404), storing an exploration (redirect plus database row), each validation failure (unknown slug, state that is not an object, oversized state, missing seed), and restoring an exploration.
- **Frontend:** `npm run types:check` and `npm run check`. Unit tests for `parseState` and the binning code are proposed under [Open questions](#open-questions).

## Later concepts

The design accommodates these without changing its structure:

- **Normal-distribution explorer** and **Student-t vs normal**: new `DistKind` variants and `pdf_grid` parameters. They run on the main thread only.
- **Marginal vs conditional** (Simpson's paradox, odds-ratio noncollapsibility, GLMM subject-specific vs population-averaged effects, regression to the mean): simulations that return several columns. These exports return a `#[wasm_bindgen]` struct with one getter per column (for example `x()`, `y()`, `group()`), each a typed array. Model fitting (logistic regression and GLMM approximations) goes in `stats-core`.
- **Bayesian updating**: conjugate posteriors and grid posteriors are cheap batch calls on the main thread. Cached MCMC draws come later from a queued job that depends on `stats-core` natively and stores the draws for the page to load.

## Open questions

The toolchain questions were settled before scaffolding: rustup through `~/System`, the Laravel CLI behind a `laravel` wrapper, and wasm-pack, wasm-bindgen, and binaryen from Homebrew. See [Toolchain](#toolchain).

These remain open:

1. **Concept seeding.** A migration per concept follows the docs. An idempotent seeder is easier when editing summaries. I recommend migrations.
2. **Share flow.** The Inertia redirect described above fits the framework. A JSON endpoint would keep the URL unchanged until the reader copies the link. I recommend the redirect.
3. **Histogram scale.** Raw sums with the axis following kμ ± 4.5σ√k, or standardized sums (S − kμ)/(σ√k) on a fixed axis? Raw sums keep the KaTeX numbers meaningful. Standardized sums show convergence to one fixed curve. I recommend raw sums by default, with a toggle for standardized sums.
4. **Frontend unit tests.** Vite Plus ships a test runner (`vp test`). Should v1 add unit tests for `parseState` and binning?
5. **Bimodal shock.** Is a normal mixture right, or would a two-point (Bernoulli) shock be clearer? A two-point shock makes the sum binomial, which is a second classic route to the normal.
