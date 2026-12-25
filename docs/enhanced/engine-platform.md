# Engine platform: evidence-first architecture

Badgr's original CLI, SQLite records and existing guarded automation remain intact. The additive platform separates **project declarations**, **installed names/package metadata**, **selected pinned capability probes**, **artifact compatibility**, **owned execution**, and **finalized measured evidence**. A project can appear in the registry without an adapter or supported artifact; this is not an invitation to execute it.

## Entry points

```sh
badgr enhance engine-platform
badgr enhance engine-platform --site-packages /absolute/path/to/site-packages
badgr enhance engine-discovery-status
badgr enhance engine-discover --refresh --interval-minutes 1440
badgr enhance engine-archive
badgr enhance engine-probe --engine llama.cpp --binary /absolute/path/to/llama-server --sha256 FULL_SHA256 --archive
badgr enhance engine-probe --engine ollama --endpoint http://127.0.0.1:11434
badgr enhance engine-probe --engine muse-inference --endpoint http://127.0.0.1:8000
badgr enhance engine-research-plan --config private-planning-input.json --dry-run
badgr enhance engine-managed-plan --config exact-local-selection.json --dry-run
```

The inventory commands scan bounded installed names and exact small Python package metadata only, without running executables, importing packages, querying endpoints, scanning model files, or downloading models. A package or executable name is a hint; absence is **not observed** in the bounded scan, not proof of absence. The 39-entry pinned declaration catalog is separate public research metadata. Wrapper/fork lineage and vendor-declared capabilities are not native measurements. The private dashboard **Inference engines** page uses the same read-only inventory; demonstration mode does not inspect the actual host.

The explicit selected binary probe accepts a full SHA-256 trust pin, absolute path, and only recognized native llama.cpp metadata commands (`--version`, `--help`, `--list-devices`). It canonicalizes and streams the selected file, revalidates its identity around bounded commands, passes a narrow environment (no API keys or model credentials), and stores categorized capability advertisement, not raw logs or actual benchmark results. A CPU/device/format/launch flag not established by the actual response remains **unknown**; publisher declarations never fill this gap. The stable probe digest covers the normalized evidence and exact pinned executable rather than volatile startup log timestamps. A probe does not verify the runtime's complete mapped library closure or model fit.

Attached Ollama or local OpenAI-shaped adapters can query bounded loopback protocol metadata only. This dedicated capability probe accepts literal `127.0.0.1`, `[::1]` or `localhost` (pinned to IPv4 loopback without DNS), with ordinary verified HTTPS where selected. It issues fixed metadata GETs only, with a five-second total deadline, 16 KiB response-header and 2 MiB response-body limits, strict JSON roster validation, no redirects or compressed responses, and cancellation throughout the response. Ollama requires an actual valid model roster and reported version; OpenAI-shaped model rosters do not establish a version. The count is only the advertised roster after excluding known cloud indicators, not proof of local placement. Invalid or unavailable protocol responses produce a categorical `probe-failed` result (exit 2), with sanitized reason in CLI output; optional `--archive` records the metadata-only failure status, not the endpoint, model identifiers, raw response, authorization or benchmark. Cancellation observed before the synchronous archive append returns exit 130 and skips the append. A cancellation during storage initialization may still create/open the private store; no capability row is appended. They cannot prove native implementation, effective device, model placement, process ownership, or full artifact identity; they do not receive launch permission. Muse Inference has a named attached metadata-only adapter using exactly the
same existing loopback `GET /v1/models` contract from its pinned upstream
README. Its publisher-declared wrapper/ExecuTorch relationship is shown
separately from observed implementation family (unknown); even a matching
advertised Muse model ID is not proof of the actual server, version, device,
weights, local placement, fit, generation or quality. No managed backend,
installation or binary execution is provided. Liquid4All LFM3 Metal remains
discovered-only: the pinned publisher README declares Apple10+ neural
accelerators (M5/M6 or equivalent mobile generations), not M2; the repository
license remains unresolved and the published first-run workflow downloads
dependencies and model artifacts. See [catalog evidence](ENGINE-CATALOG.md).
The existing separate legacy endpoint features remain unchanged. The new registry does not turn a generic HTTP endpoint into a measured engine-specific result.

The separate project-discovery collector is opt-in and metadata-only. `engine-discover` without `--refresh` is a read-only due/status preview; an explicit refresh runs one bounded cycle when due, under the existing global lock, then stores only sanitized version/candidate evidence in its private app-home cache. The interval is adjustable; cached dashboard status is read-only and never triggers network. No permanent scheduler is installed or started. An explicit probe may append its categorized capability evidence using `--archive` (not a measured benchmark). The engine observation archive remains separate from capability evidence; old benchmark rows are never retrospectively promoted.

## Standardized identity

A registry record includes `engineId/projectId`, implementation family (unknown for wrappers unless independently established), adapter kind, availability, version/executable/probe digests, capability evidence states, explicit execution ownership, admission and metadata-only measurement scope. Existing stored backend names and records are **not** rewritten. `llama.cpp-cpu/cuda/metal/vulkan/rocm` refer to the same project family but distinct adapters/settings; the existing automatic guarded path remains CPU/CUDA/Metal. The old MLX HTTP server kind is `mlx`, while the manual native worker uses `mlx-lm` and a separately verified local safetensors manifest. Different quantizations, exact artifacts, hardware, source, runtime build, requested configuration, effective observed placement, cache policy, workload and comparison scope are never silently pooled.

The typed managed bridge prepares one explicit local GGUF identity (full file SHA, exact revision if known, quant, path), a pinned native executable, selected backend, bounded context/seed/workload/typed options and independent conservative resource constraints. Explicit safe-fit (default) and maximum-capacity are preserved as different requested planning profiles with the same minimum RAM/VRAM/disk reserves. The CLI exposes only the existing scheduler's **dry-run**. The source API is also preview-only, including if a caller sets an explicit execute boolean. The existing scheduler has an additive optional executable pin requiring Linux running executable/library proof and clean source closure after load and **before** scoring. A subsequent reviewed, code-owned opaque admission ticket must bind current engine, model, hardware and workload under existing locks before the new research path may call the original scheduler. Existing explicit legacy scheduled-run remains available. Every ordinary guard remains in effect; legacy configurations without the new pin preserve their old identity. No automatic caller JSON proof, alternative shell launcher, fallback, or forced re-run. New live admission remains disabled in the discovery/planning interfaces until reviewed together with real native validation.

MLX-LM has a separate explicit manual native worker, with true Apple Silicon requirement, external volume and exact artifact/runtime closure checks, independent physical-footprint/swap/pageout/resource guard. It is not a llama.cpp Metal alias or an HTTP inference proxy. The adapter is source-tested; a verified physical native benchmark and finalized archive handler are still required. See [MLX native adapter](mlx-owned-native.md).

The initial planner is a bounded **preview**, not a scheduler that trusts caller evidence or selects a winner by default. Controlled comparisons and best-achievable profiles, cold/warm and exact work identity remain separate. See [research preview](multi-engine-research-preview.md) and [declared project catalog](ENGINE-CATALOG.md). No new engine installs, weights, services, hardware tests or OS jobs are launched by this milestone.

### Archive-derived measured recommendation (read-only)

```sh
badgr enhance engine-recommend --objective speed
badgr enhance engine-recommend --objective performance
badgr enhance engine-recommend --objective performance-device-memory
badgr enhance engine-recommend --objective performance-host-memory
```

This is separate from research-plan previews and legacy matched agent-case
recommendations. It reads an existing private SQLite archive through one
read-only snapshot transaction, without creating a missing database, changing
preferences, appending records, acquiring an execution lock or publishing
anything. The CLI checks the original archive home/parent and database identity before
and after the read-only snapshot. Native POSIX device/inode identifiers are
read as exact BigInts and compared internally as decimal strings, not lossy
Numbers. A refusal reports only a fixed category, never raw paths, file IDs
or native error text. This is not an adversarial same-UID
path-race attestation. Only this actual local SQLite path can report
`archiveReplayVerified:true`; store-injected and pure reducers validate input
but never attest an on-disk archive. Each local finalized observation and categorical status is replayed
through the existing exact archive validators. External imports, estimates,
installed capability hints and ordinary legacy observations are not promoted.
A missing/unverified archive returns a categorical status; Windows requires
verifiable local file identity and managed ACL evidence, not a permissive fallback.
SQLite's ordinary read-side WAL bookkeeping may still occur.

The selected axes are generation rate (maximize), native first-token latency
(minimize), or both plus explicitly selected guarded host or device memory
(minimize). First streamed content is not substituted for exact TTFT. Missing
metrics stay null, and partial/unmeasured/unsupported/failed rows are
informational. The built-in aggregation contract requires complete measured
case samples (or exact whole-session memory method). A frontier is reported
only within an identical controlled comparison fingerprint and metric method
roster with at least two distinct verified builds. Multiple complete records
for one build/profile are not cherry-picked or averaged; ties remain on the
frontier. Different effective settings, artifact bytes, hardware, workload,
methods or profiles do not become an overall ranking. Best-achievable rows
remain informational because v1 has no trusted complete bounded-search winner
proof. There is no statistical significance claim.

The bounded reader uses 64-record pages, a combined 512-record sentinel,
20,000 linked record reads and 128 MiB replay-byte limit; an exhausted or
ambiguous proof returns no partial ranking. A single profile is bounded to
128 observations before pairwise Pareto evaluation. The current independent
engine archive positive lane is inference-only, so Agentic/General ratings
remain explicitly unmeasured by this protocol; their independent validated
ratings and public data remain untouched. No combined score or native launch
authority is issued.
