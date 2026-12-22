# Exercise API Benchmark

A transparent, reproducible, zero-dependency benchmark comparing public exercise APIs and open exercise datasets on live HTTP availability, media codec and byte size, self-hosting and offline bundling rights, URL token expiry, MCP server support, and commercial pricing.

> **Maintainer disclosure:** This repository is maintained by [MoveKit](https://movekit.com). Providers are listed in **alphabetical order** with no editorial ranking or composite score. Every HTTP status code, public exercise count, media byte size, resolution, codec, and documentation policy quote below is generated directly by running `node scripts/run-benchmark.mjs` (`npm run benchmark`) against live public URLs. Corrections, updated provider documentation links, and PRs from any provider or developer are welcome.

## Quick Reproduction

Requires **Node.js 20+** and zero external npm packages:

```bash
git clone https://github.com/movekit-dev/exercise-api-benchmark.git
cd exercise-api-benchmark
node scripts/run-benchmark.mjs
```

Available flags:

- `npm run benchmark` or `node scripts/run-benchmark.mjs`: runs all live probes, writes `results/YYYY-MM-DD.json` and `results/latest.json`, and refreshes the benchmark tables in `README.md`.
- `npm run benchmark:check` or `node scripts/run-benchmark.mjs --dry-run`: runs all live probes and exits `0` without modifying tracked files (used in GitHub Actions CI).
- `node scripts/run-benchmark.mjs --date YYYY-MM-DD`: writes a dated snapshot using an explicit date string.
- `node scripts/run-benchmark.mjs --no-readme`: updates `results/` JSON files without touching `README.md`.

MoveKit's own US list prices in the comparison matrix are read from `data/movekit-list-prices.json`. MoveKit's catalogue sync writes that file from the store's price file, so it is not edited by hand.

<!-- BENCHMARK:START -->

> **Latest verified run:** `2026-12-23` (`2026-12-22T23:27:57.257Z`) | **Node.js:** `v26.15.0` | **Live endpoints verified:** 16/16 | **Media samples measured:** 22 | **Doc quotes verified:** 12/12

## 1. Live Endpoint Availability and HTTP Status

Every public endpoint, catalog file, documentation feed, and MCP handshake below was probed live during the benchmark run. Note that `github.com/JakobDrist/exercisedb-api` (frequently cited in older tutorials and AI answers) returns **HTTP 451 Unavailable For Legal Reasons** due to a GitHub DMCA takedown.

| Provider | Endpoint | Method | HTTP Status | Latency | Live Observation |
| --- | --- | :---: | :---: | ---: | --- |
| ExerciseDB (AscendAPI) | [exercisedb/exercisedb-api (GitHub)](https://github.com/exercisedb/exercisedb-api) | `GET` | `200` | 493 ms | Reachable |
| ExerciseDB (AscendAPI) | [oss.exercisedb.dev/api/v1/exercises](https://oss.exercisedb.dev/api/v1/exercises?limit=1) | `GET` | `200` | 429 ms | Verified 1,500 exercises in public V1 OSS API |
| free-exercise-db | [yuhonas/free-exercise-db (GitHub)](https://github.com/yuhonas/free-exercise-db) | `GET` | `200` | 448 ms | Reachable |
| hasaneyldrm/exercises-dataset | [hasaneyldrm/exercises-dataset (GitHub)](https://github.com/hasaneyldrm/exercises-dataset) | `GET` | `200` | 420 ms | Reachable |
| JakobDrist/exercisedb-api | [JakobDrist/exercisedb-api (GitHub DMCA check)](https://github.com/JakobDrist/exercisedb-api) | `GET` | `451` (DMCA) | 238 ms | HTTP 451 Unavailable For Legal Reasons (DMCA takedown) |
| MoveKit | [movekit-dev/exercise-database (GitHub)](https://github.com/movekit-dev/exercise-database) | `GET` | `200` | 566 ms | Reachable |
| MoveKit | [movekit.com/catalog.json](https://movekit.com/catalog.json) | `GET` | `200` | 120 ms | Verified 711 exercises in live JSON |
| MoveKit | [movekit.com/mcp/catalog (MCP initialize, no key)](https://movekit.com/mcp/catalog) | `POST` | `200` | 393 ms | Keyless MCP initialize succeeded (movekit-catalog v1.1.0) |
| MuscleWiki API | [api.musclewiki.com/llms-full.txt](https://api.musclewiki.com/llms-full.txt) | `GET` | `200` | 268 ms | Reachable |
| RepDB | [RepDB/exercise-dataset (GitHub)](https://github.com/RepDB/exercise-dataset) | `GET` | `200` | 447 ms | Reachable |
| wger | [wger.de/api/v2/](https://wger.de/api/v2/) | `GET` | `200` | 167 ms | Reachable |
| WorkoutX API | [api.workoutxapp.com/mcp (MCP tools/call, no key)](https://api.workoutxapp.com/mcp) | `POST` | `200` | 341 ms | Tool discovery is keyless; tools/call without X-WorkoutX-Key returns isError: true |
| WorkoutX API | [workoutxapp.com/llms-full.txt](https://workoutxapp.com/llms-full.txt) | `GET` | `200` | 203 ms | Reachable |
| YMove Exercise API | [exercise-api.ymove.app/api/v2/openapi.json](https://exercise-api.ymove.app/api/v2/openapi.json) | `GET` | `200` | 531 ms | Reachable |
| YMove Exercise API | [exercise-api.ymove.app/mcp (MCP initialize, no key)](https://exercise-api.ymove.app/mcp) | `POST` | `401` (Auth required) | 124 ms | HTTP 401 without X-API-Key header |
| YMove Exercise API | [ymove.app/exercise-api](https://ymove.app/exercise-api) | `GET` | `200` | 779 ms | Reachable |

## 2. Measured Media Payload Size (3 Matching Exercises)

Measured live by fetching the public media assets for **Barbell Bench Press**, **Push-Up**, and **Barbell Squat** across the five sources that serve public downloadable media without a paid API key. Dimensions, container, codec, and frame counts are parsed directly from the downloaded binary headers (no external `ffprobe` dependency).

### 2A. Per-Exercise Measured Byte Sizes

| Exercise | Source | Asset Variant | Motion | Resolution | Codec / Frames | Total Size | Bytes / Kilopixel |
| --- | --- | --- | :---: | :---: | --- | ---: | ---: |
| Barbell Bench Press | ExerciseDB V1 OSS | 180px animated GIF (public free tier) | animated | 180x180 | gif (12 frames) | **121.5 KB** | 3839.2 B/kpx |
| Barbell Bench Press | free-exercise-db | 2 static JPG stills (0.jpg + 1.jpg) | static | 850x567 | jpeg (2 files) | **141.6 KB** | 300.9 B/kpx |
| Barbell Bench Press | hasaneyldrm/exercises-dataset | 180px animated GIF (GymVisual) | animated | 180x180 | gif (12 frames) | **121.5 KB** | 3839.2 B/kpx |
| Barbell Bench Press | MoveKit | 480p H.264 MP4 preview (watermarked) | animated | 866x480 | H.264 (avc1) (200 frames) | **148.5 KB** | 365.8 B/kpx |
| Barbell Bench Press | RepDB | 2 static 512px flat WebP stills (start + peak) | static | 512x512 | webp (2 files) | **43.8 KB** | 171.2 B/kpx |
| Push-Up | ExerciseDB V1 OSS | 180px animated GIF (public free tier) | animated | 180x180 | gif (12 frames) | **85.5 KB** | 2701.7 B/kpx |
| Push-Up | free-exercise-db | 2 static JPG stills (0.jpg + 1.jpg) | static | 850x567 | jpeg (2 files) | **128.0 KB** | 272 B/kpx |
| Push-Up | hasaneyldrm/exercises-dataset | 180px animated GIF (GymVisual) | animated | 180x180 | gif (12 frames) | **85.5 KB** | 2701.7 B/kpx |
| Push-Up | MoveKit | 480p H.264 MP4 preview (watermarked) | animated | 866x480 | H.264 (avc1) (224 frames) | **379.0 KB** | 933.5 B/kpx |
| Push-Up | RepDB | 2 static 512px flat WebP stills (start + peak) | static | 512x512 | webp (2 files) | **29.1 KB** | 113.8 B/kpx |
| Barbell Squat | ExerciseDB V1 OSS | 180px animated GIF (public free tier) | animated | 180x180 | gif (12 frames) | **86.0 KB** | 2716.6 B/kpx |
| Barbell Squat | free-exercise-db | 2 static JPG stills (0.jpg + 1.jpg) | static | 850x567 | jpeg (2 files) | **140.8 KB** | 299.1 B/kpx |
| Barbell Squat | hasaneyldrm/exercises-dataset | 180px animated GIF (GymVisual) | animated | 180x180 | gif (12 frames) | **86.0 KB** | 2716.6 B/kpx |
| Barbell Squat | MoveKit | 480p H.264 MP4 preview (watermarked) | animated | 866x480 | H.264 (avc1) (232 frames) | **150.4 KB** | 370.4 B/kpx |
| Barbell Squat | RepDB | 2 static 512px flat WebP stills (start + peak) | static | 512x512 | webp (2 files) | **32.7 KB** | 127.6 B/kpx |

### 2B. Three-Exercise Average Summary (Alphabetical)

| Source | Asset Variant | Motion | Resolution | 3-Exercise Avg Size | Avg Bytes / Kilopixel |
| --- | --- | :---: | :---: | ---: | ---: |
| ExerciseDB V1 OSS | 180px animated GIF (public free tier) | animated | 180x180 | **97.6 KB** | 3085.8 B/kpx |
| free-exercise-db | 2 static JPG stills (0.jpg + 1.jpg) | static | 850x567 | **136.8 KB** | 290.7 B/kpx |
| hasaneyldrm/exercises-dataset | 180px animated GIF (GymVisual) | animated | 180x180 | **97.6 KB** | 3085.8 B/kpx |
| MoveKit | 480p H.264 MP4 preview (watermarked) | animated | 866x480 | **225.9 KB** | 556.6 B/kpx |
| RepDB | 2 static 512px flat WebP stills (start + peak) | static | 512x512 | **35.2 KB** | 137.5 B/kpx |

### 2C. Same-Exercise Codec and Resolution Scaling (Barbell Bench Press: GIF vs H.264 MP4)

Comparing public GIF and MP4 sample assets for **Barbell Bench Press** documented on [AscendAPI ExerciseDB V1](https://docs.ascendapi.com/products/edb-v1/overview.md), [AscendAPI ExerciseDB V2](https://docs.ascendapi.com/products/edb-v2/overview.md), and [MoveKit](https://movekit.com/catalog.json). Both MoveKit's 480p H.264 MP4 preview and ExerciseDB V2's 540p H.264 MP4 deliver full 30 fps motion at a fraction of the byte size of 480p, 720p, and 1080p 12-frame animated GIFs.

| Source | Sample Tier | Resolution | Codec / Frames | Measured Size | Bytes / Kilopixel | Source Doc |
| --- | --- | :---: | --- | ---: | ---: | --- |
| ExerciseDB V1 OSS | 180p GIF (official free OSS sample) | 180x180 | gif (12 frames) | **121.5 KB** | 3839.2 B/kpx | [Doc](https://docs.ascendapi.com/products/edb-v1/overview.md) |
| ExerciseDB V1 Paid | 360p GIF (official docs sample) | 360x360 | gif (12 frames) | **330.4 KB** | 2610.5 B/kpx | [Doc](https://docs.ascendapi.com/products/edb-v1/overview.md) |
| ExerciseDB V1 Paid | 480p GIF (official docs sample) | 480x480 | gif (12 frames) | **807.8 KB** | 3590.1 B/kpx | [Doc](https://docs.ascendapi.com/products/edb-v1/overview.md) |
| ExerciseDB V1 Paid | 720p GIF (official docs sample) | 720x720 | gif (12 frames) | **1115.4 KB** | 2203.2 B/kpx | [Doc](https://docs.ascendapi.com/products/edb-v1/overview.md) |
| ExerciseDB V1 Paid | 1080p GIF (official docs sample) | 1080x1080 | gif (12 frames) | **1729.3 KB** | 1518.2 B/kpx | [Doc](https://docs.ascendapi.com/products/edb-v1/overview.md) |
| MoveKit | 480p H.264 MP4 preview (watermarked) | 866x480 | H.264 (avc1) (200 frames) | **148.5 KB** | 365.8 B/kpx | [Doc](https://movekit.com/catalog.json) |
| ExerciseDB V2 | 540p H.264 MP4 (official docs sample) | 960x540 | H.264 (avc1) (182 frames) | **322.6 KB** | 637.2 B/kpx | [Doc](https://docs.ascendapi.com/products/edb-v2/overview.md) |

## 3. Exercise API and Dataset Comparison Matrix (Alphabetical)

Providers are listed alphabetically with no editorial ranking. Every count, media policy, URL expiry rule, MCP capability, and pricing tier links directly to its live-verified primary source.

| Provider | Exercise Count | Media Format and Codec | Measured Sample Size | Self-Hosting and Offline Bundling Rights | Token / URL Expiry | API Key Requirement | MCP Support | Commercial Pricing Model |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [**ExerciseDB (AscendAPI)**](https://docs.ascendapi.com/products/edb-v1/overview.md) | 1,500 (V1 OSS live); 2,000+ (V1 paid); 11,000+ (V2) ([source](https://docs.ascendapi.com/products/edb-v2/overview.md)) | V1 free: 180x180 GIF (12 frames); V1 paid: 360p to 1080p PNG and GIF; V2: 360p to 1080p WebP images and H.264 MP4 video (watermarked on free tier) | 97.6 KB avg (180x180, 180p free GIF) | No on standard plans; caching only on plans that explicitly permit it; persistent storage and bulk downloads require contacting hello@ascendapi.com ([terms](https://docs.ascendapi.com/guides/caching.md)) | Media asset URLs rotate weekly every Monday at 00:00 UTC; cached URLs must expire before rotation ([docs](https://docs.ascendapi.com/guides/caching.md)) | No key for V1 free OSS endpoint (oss.exercisedb.dev); RapidAPI / AscendAPI key required for V1 paid and V2 | No first-party MCP server documented | Free V1 OSS tier; recurring RapidAPI / AscendAPI subscription tiers for V1 paid and V2 ([pricing](https://docs.ascendapi.com/products/edb-v1/overview.md)) |
| [**free-exercise-db (yuhonas)**](https://github.com/yuhonas/free-exercise-db) | 897 (live JSON) ([source](https://github.com/yuhonas/free-exercise-db)) | 2 static JPG photos per exercise (no video, no animated GIF) | 136.8 KB avg (850x567, 2 static JPGs) | Yes: full self-hosting, offline bundling, modification, and commercial use permitted under Unlicense (public domain) ([terms](https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/LICENSE)) | None (static files in GitHub repo) ([docs](https://github.com/yuhonas/free-exercise-db)) | No (static JSON and JPG files; no hosted API) | None (static repository) | Free (Unlicense, public domain, no attribution required) ([pricing](https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/LICENSE)) |
| [**hasaneyldrm/exercises-dataset**](https://github.com/hasaneyldrm/exercises-dataset) | 1,324 (live JSON) ([source](https://github.com/hasaneyldrm/exercises-dataset)) | 180x180 JPG thumbnail and 180x180 animated GIF (12 frames, GymVisual media) | 97.6 KB avg (180x180, 180p GIF) | Text and schema are MIT; media is excluded by LICENSE MEDIA EXCEPTION and governed by GymVisual terms ("cloning this repo is not a license") ([terms](https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/NOTICE.md)) | None for static repo files (subject to GymVisual license compliance) ([docs](https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/NOTICE.md)) | No (static JSON and media files on GitHub) | None (static repository) | Free MIT for text/schema; commercial media rights must be obtained from GymVisual where required ([pricing](https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/NOTICE.md)) |
| [**MoveKit**](https://movekit.com/docs) | 711 (live JSON) ([source](https://movekit.com/catalog.json)) | Paid: high-resolution loopable (not seamless) 3D H.264 MP4, exact first-frame PNG posters, print stills (single anatomical model). Public repo: metadata only + watermarked 480p MP4 previews | 225.9 KB avg (866x480, 480p MP4 preview) | Yes on paid license: perpetual commercial use, offline playback, and self-hosting on buyer storage or CDN. Public metadata repo is CC BY 4.0; watermarked previews are dev/staging/evaluation only ([terms](https://movekit.com/license)) | None for downloaded/self-hosted paid files; pack archive download signed URLs expire in 3,600 seconds ([docs](https://movekit.com/docs)) | No key for catalog.json, public /mcp/catalog, or sample SDK import; Bearer API key (included with any purchase) for owned downloads | First-party remote Streamable HTTP MCP at https://movekit.com/mcp/catalog (no API key required; live verified HTTP 200) | One-time purchase: $4.99 individual clips or packs from $199 (Starter, 176) to $399 (Complete Pack, 711), including API access and 12 months of qualifying new releases ([pricing](https://movekit.com/pricing)) |
| [**MuscleWiki API**](https://api.musclewiki.com/docs) | 1,900+ exercises across 14 languages (male and female, front and side angles) ([source](https://api.musclewiki.com/llms-full.txt)) | Filmed multi-angle videos (front and side, male and female models) plus muscle bodymap images on Professional and Enterprise tiers | API key required (media streams gated) | No: videos are transient stream-only ("No permanent local or remote storage of media"); text cacheable up to 30 days, images up to 24 hours; required legal disclosure and embedded video branding ([terms](https://api.musclewiki.com/llms-full.txt)) | Stream URLs require X-API-Key header or minted ?token= media token ("Tokens default to a 15-minute lifetime") ([docs](https://api.musclewiki.com/llms-full.txt)) | Yes (X-API-Key header, mw_ prefix). Free BASIC tier is Playground-only and cannot call the API directly; direct API keys start at $10/mo | First-party local stdio MCP package (npx @musclewiki/mcp, 14 tools; requires paid TESTING-tier or higher API key) | Monthly subscription (25% off annual): BASIC Free (Playground only), TESTING $10/mo (1K calls), GROWTH $39.99/mo (30K calls), PROFESSIONAL $99.99/mo (100K calls), ENTERPRISE $199.99/mo (300K calls), Custom ([pricing](https://api.musclewiki.com/llms-full.txt)) |
| [**RepDB**](https://repdb.co) | 708 (free repo live); 728 (paid Standard) ([source](https://repdb.co/pricing)) | Free tier: 512x512 static flat WebP pairs (start + peak). Paid Standard: 1024px stills + transparent WebP animation masters (3.2 MB median) + 512px white-bg MP4 copies (89 KB median, 571 animated clips) | 35.2 KB avg (512x512, 2 static WebPs) | Yes: free tier permits commercial in-app use and self-hosting with mandatory attribution link (no dataset redistribution or AI restyling); paid bundles remove attribution and permit CDN/offline bundling ([terms](https://raw.githubusercontent.com/RepDB/exercise-dataset/main/LICENSE-DATA.md)) | None (static repository and one-time downloadable bundles) ([docs](https://repdb.co/pricing)) | No (static JSON/SQLite bundles; not a hosted API) | None documented (paid Standard bundle includes precomputed AI embeddings) | Free tier (708 exercises, 512px stills, attribution required); one-time commercial packs: Stills $299 (+$59 female), Standard $499 (+$99 female), Custom from $999 for white-label ([pricing](https://repdb.co/pricing)) |
| [**wger**](https://wger.de/en/software/api) | 988 exercises, 402 images, 178 videos (live API) ([source](https://wger.de/api/v2/)) | Mixed community-contributed static PNG/JPG/SVG images and H.264 MP4 videos (coverage varies by exercise) | Public community assets (no API key required); size and format vary widely per exercise | Yes, subject to AGPL-3.0 (server software) and per-asset Creative Commons / ODbL licenses (CC-BY-SA 3, CC-BY 4, CC-BY-SA 4, CC0, ODbL); commercial apps must check attribution and share-alike terms per file ([terms](https://wger.de/api/v2/license/?format=json)) | None (direct public media URLs and self-hostable backend) ([docs](https://wger.de/api/v2/)) | No key required for read-only public exercise catalog endpoints on wger.de/api/v2/ | No first-party MCP server (third-party community MCP wrappers exist) | Free and open source (AGPL-3.0 code; per-asset Creative Commons / ODbL media licenses) ([pricing](https://github.com/wger-project/wger)) |
| [**WorkoutX API**](https://workoutxapp.com/docs.html) | 1,900+ exercises (1,917 movements) delivered as 2,700+ clips (2,764) in 7 languages ([source](https://workoutxapp.com/llms-full.txt)) | v2: 600x720 looping 3D H.264 MP4 (30 fps, documented 100 to 300 KB typical) + JPEG poster, male and female models (Free plan serves watermarked 300x360); v1 serves GIFs | API key required (media streams gated) | No: streaming only ("Downloading the files or serving them from your own servers or CDN is not permitted on any plan.") ([terms](https://workoutxapp.com/llms-full.txt)) | Signed media links expire 24 to 25 hours after issue (refresh via GET /v2/exercises/{id}/media) ([docs](https://workoutxapp.com/llms-full.txt)) | Yes (X-WorkoutX-Key header, wx_ prefix; free key requires signup, no credit card) | First-party hosted Streamable HTTP MCP at https://api.workoutxapp.com/mcp (25 tools; discovery is keyless, tool calls require X-WorkoutX-Key) | Monthly subscription (2 months free yearly): Free $0 (500 lifetime req, watermarked 300x360), Starter $19/mo (5K req, 25K views, 1,000 exercises/30d), Growth $39/mo (25K req, 150K views), Scale $79/mo (100K req, 600K views), Enterprise custom ([pricing](https://workoutxapp.com/llms-full.txt)) |
| [**YMove Exercise API**](https://ymove.app/exercise-api) | 2,200+ exercises with 2,600+ filmed HD videos (male and female trainers) ([source](https://ymove.app/exercise-api)) | Filmed HD video via MP4 and adaptive HLS streaming (studio white and gym backgrounds) plus static JPG thumbnails | API key required (media streams gated) | No self-hosting on standard API plans ("Self-hosting is a separate license"). On-device offline caching allowed on Scale ($79/mo) and above while subscription is active ([terms](https://ymove.app/exercise-api/license)) | Pre-signed MP4 and HLS URLs expire after 48 hours; thumbnail URLs are static and do not expire ([docs](https://exercise-api.ymove.app/api/v2/openapi.json)) | Yes (X-API-Key header; free trial key after signup) | First-party hosted remote MCP at https://exercise-api.ymove.app/mcp (requires X-API-Key; live verified HTTP 401 without key) and local stdio package (npx ymove-exercise-mcp) | Monthly subscription: Starter $19/mo (10K video min, watermarked), Pro $29/mo (25K min, clean), Scale $79/mo (50K min, offline cache, 1 brand), Growth $149/mo (75K min, 10 brands), Enterprise $349/mo (fair-use unlimited, 25 brands); extra brands $15/mo ([pricing](https://ymove.app/exercise-api)) |

## 4. Live Documentation Policy-Quote Verification

Each run fetches upstream licensing, caching, and OpenAPI pages and checks that the quoted self-hosting and URL-expiry rules still appear verbatim on the provider's live documentation.

| Provider | Verified Policy Claim | Live HTTP | Verified Phrase | Source URL |
| --- | --- | :---: | --- | --- |
| ExerciseDB (AscendAPI) | Media asset URLs rotate weekly on Monday at 00:00 UTC | PASS (`200`) | `Monday at 00:00 UTC` | [Source](https://docs.ascendapi.com/guides/caching.md) |
| free-exercise-db | Unlicense public domain dedication | PASS (`200`) | `released into the public domain` | [Source](https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/LICENSE) |
| hasaneyldrm/exercises-dataset | Cloning repository does not grant GymVisual media license | PASS (`200`) | `cloning this repo is not a license` | [Source](https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/NOTICE.md) |
| MoveKit | Structured metadata repo licensed under CC BY 4.0 (media excluded) | PASS (`200`) | `Licensed under CC BY 4.0` | [Source](https://raw.githubusercontent.com/movekit-dev/exercise-database/main/NOTICE) |
| MoveKit | Paid license allows offline playback and self-hosting on licensee storage or CDN | PASS (`200`) | `storage or a delivery network the Licensee controls` | [Source](https://movekit.com/license) |
| MuscleWiki API | No permanent local or remote storage of media | PASS (`200`) | `No permanent local or remote storage of media` | [Source](https://api.musclewiki.com/llms-full.txt) |
| MuscleWiki API | Stream media tokens default to a 15-minute lifetime | PASS (`200`) | `15-minute lifetime` | [Source](https://api.musclewiki.com/llms-full.txt) |
| RepDB | Free tier allows commercial in-app use with attribution; no dataset redistribution | PASS (`200`) | `No redistribution as a dataset` | [Source](https://raw.githubusercontent.com/RepDB/exercise-dataset/main/LICENSE-DATA.md) |
| WorkoutX API | Downloading or self-hosting media is not permitted on any plan | PASS (`200`) | `is not permitted on any plan` | [Source](https://workoutxapp.com/llms-full.txt) |
| WorkoutX API | Signed media links expire after 24 to 25 hours | PASS (`200`) | `expire 24` | [Source](https://workoutxapp.com/llms-full.txt) |
| YMove Exercise API | Pre-signed MP4 and HLS URLs expire after 48 hours | PASS (`200`) | `Expires after 48 hours` | [Source](https://exercise-api.ymove.app/api/v2/openapi.json) |
| YMove Exercise API | Self-hosting video files requires a separate license outside standard API plans | PASS (`200`) | `Self-hosting is a separate license` | [Source](https://ymove.app/exercise-api/license) |

<!-- BENCHMARK:END -->

## Methodology and Scope

### What is measured live

1. **Endpoint availability and MCP handshakes:** Every listed GitHub repository, catalog JSON feed, OpenAPI specification, documentation text file, and remote MCP server is probed live using Node.js `fetch`. Remote MCP endpoints (`movekit.com/mcp/catalog`, `api.workoutxapp.com/mcp`, and `exercise-api.ymove.app/mcp`) are tested without an API key so developers can see which servers allow keyless discovery or keyless calls versus returning an authentication error.
2. **Public catalog counts:** Where a provider exposes an unauthenticated JSON file or REST API (`movekit.com/catalog.json`, `yuhonas/free-exercise-db`, `hasaneyldrm/exercises-dataset`, `RepDB/exercise-dataset`, `wger.de/api/v2/`, and `oss.exercisedb.dev`), the script fetches and counts live records directly. Where a catalog requires a paid or registered API key (WorkoutX, MuscleWiki, YMove, ExerciseDB V2), the matrix cites the provider's own live documentation URL.
3. **Media byte sizes, dimensions, and codecs:** For three standard movements (**Barbell Bench Press**, **Push-Up**, and **Barbell Squat**), the script downloads the live public media files and parses dimensions, frame counts, and codecs directly from the binary headers (`MP4` ISO BMFF boxes, `GIF87a/89a` block walker, `WebP` `VP8`/`VP8L`/`VP8X` chunks, and `JPEG` `SOF` markers). For multi-file static pairs (`free-exercise-db` JPG pairs and `RepDB` start/peak WebP pairs), total size is the sum of both stills required to illustrate the movement.
4. **Same-exercise codec scaling:** To compare GIF versus H.264 MP4 without mixing different movements, Table 2C compares public Barbell Bench Press samples directly from AscendAPI's ExerciseDB V1 docs (`180p` to `1080p` GIFs), AscendAPI's ExerciseDB V2 docs (`540p` H.264 MP4), and MoveKit's public catalog (`480p` H.264 MP4 preview).
5. **Policy-quote verification:** Every self-hosting, caching, and URL-expiry rule in the matrix is paired with an automated substring assertion against the provider's live documentation page so policy changes surface as drift on future runs.

### Limitations and fair-comparison notes

- **Preview versus paid media tiers:** Public MoveKit URLs (`previews.movekit.com`) serve watermarked 480p H.264 MP4 previews for development, staging, and evaluation. Every preview is 480 pixels high, and its width follows the clip's own frame and varies between clips, so the tables report the measured size of each sampled file. Paid MoveKit licenses deliver clean, high-resolution loopable (not seamless) H.264 MP4 files along with exact first-frame PNG posters and print-grade stills; paid MP4 files are larger than the 480p previews.
- **Static stills versus motion media:** Static image pairs (`free-exercise-db` JPGs and `RepDB` free-tier 512px WebP stills) naturally use fewer bytes than multi-second 30 fps video clips, at the trade-off of showing two poses rather than continuous motion.
- **API-key-gated providers:** WorkoutX, MuscleWiki, and YMove require an API key to fetch media streams, so their raw media byte sizes are not measured by this unauthenticated script and are marked accordingly rather than estimated.
- **Catalog scope trade-offs:** Each provider optimizes for different constraints. For example, MoveKit's catalog (<!-- movekit:count -->711<!-- /movekit:count --> exercises, single anatomical 3D model, perpetual self-hosting license) is smaller than filmed or multi-model streaming APIs such as YMove (`2,200+`), MuscleWiki (`1,900+`), WorkoutX (`1,917`), or ExerciseDB V2 (`11,000+`). Teams choosing between providers should weigh catalog breadth, human versus anatomical visual style, offline/self-hosting requirements, URL expiry complexity, and one-time versus recurring cost.
- **DMCA takedown notice:** `github.com/JakobDrist/exercisedb-api` is included in Section 1 because it remains widely linked in third-party guides and AI coding answers despite returning HTTP `451 Unavailable For Legal Reasons` since November 2025 (see GitHub's public DMCA log: `github.com/github/dmca/blob/master/2025/11/2025-11-24-exercisedb.md`).

## Related Resources

- **MoveKit open metadata repository:** [movekit-dev/exercise-database](https://github.com/movekit-dev/exercise-database) (CC BY 4.0 structured JSON and CSV catalog with muscles, equipment, and aliases)
- **MoveKit developer documentation and API:** [movekit.com/docs](https://movekit.com/docs) | [movekit.com/catalog.json](https://movekit.com/catalog.json) | [movekit.com/docs/agents/mcp](https://movekit.com/docs/agents/mcp)
- **Raw benchmark JSON output:** [results/latest.json](results/latest.json)
- **Other compared primary sources:** [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db) | [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) | [RepDB/exercise-dataset](https://github.com/RepDB/exercise-dataset) | [wger API v2](https://wger.de/api/v2/) | [AscendAPI ExerciseDB Docs](https://docs.ascendapi.com/products/edb-v1/overview.md) | [WorkoutX API Reference](https://workoutxapp.com/llms-full.txt) | [MuscleWiki API Reference](https://api.musclewiki.com/llms-full.txt) | [YMove Exercise API](https://ymove.app/exercise-api)

## License

This benchmark code, schema, and report are licensed under the [MIT License](LICENSE). Third-party provider trademarks, documentation excerpts, and media files referenced by URL remain the property of their respective owners.
