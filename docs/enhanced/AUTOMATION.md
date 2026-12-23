# Local automation without hand-edited configuration files

The automation workbench is optional, disabled initially, and stores preferences and private archives under the normal enhanced home. Use the dashboard, terminal menu, or equivalent flags; no JSON file needs to be edited. The low-level commands remain available for reproducible expert configurations.

```sh
node packages/badgr-local/bin/badgr-local.js enhance tui
node packages/badgr-local/bin/badgr-local.js enhance automation-status
node packages/badgr-local/bin/badgr-local.js enhance automation-config --enabled true --interval-hours 24 --benchmark-mode inference --retention keep-all
node packages/badgr-local/bin/badgr-local.js enhance automation-discover
node packages/badgr-local/bin/badgr-local.js enhance automation-run --dry-run
node packages/badgr-local/bin/badgr-local.js enhance automation-run
node packages/badgr-local/bin/badgr-local.js enhance automation-summary
```

Use `--home DIR` consistently for an isolated lab. Automatic runs require explicit enabled settings; disable with `automation-config --enabled false`. To select a model manually, copy the exact candidate ID from `automation-preview` and pass `automation-run --model ID` (the dashboard and terminal menu do this for you). Manual selection can run when automatic mode is disabled, but uses the same fit, download, duplicate and resource guards. `--force` bypasses cadence only, never a completed identity. As a narrow exception, explicit `--model ID --force` may bypass failure backoff to resume that same interrupted, immutable GGUF when its verified-format partial is still present. Ordinary unattended force still respects backoff. Preview performs bounded metadata discovery and hardware inspection, without creating a new catalog, downloading, launching or deleting; explicit discover archives a catalog.

## Cadence and discovery

A foreground `automation-watch` process checks the persistent cadence every 30 seconds; stop it with Ctrl+C. Alternatively invoke `automation-run` regularly, e.g. an operator-managed cron job using the **absolute** Node and checkout entry-point paths:

```cron
*/15 * * * * /absolute/path/node /absolute/path/badgr/packages/badgr-local/bin/badgr-local.js enhance automation-run >> /private/path/badgr-automation.log 2>&1
```

Badgr never installs this job itself. The interval preference, disabled state, local exclusive lock and exponential failure backoff govern each invocation. Stale locks require explicit recovery. The JSON summary is intended for an agent to read and report; there is no external messaging or automatic notification built into this CLI.

The runtime is automatically chosen from detected llama.cpp CUDA, Metal and CPU availability, or selected explicitly. Currently the automated acquisition pipeline uses complete single-file GGUF only. Local roots include common model folders and the private managed cache; add an existing absolute directory with `--model-root PATH` (repeatable). Daily online discovery interleaves newest-updated and widely downloaded public GGUF repositories using bounded metadata calls, not an exhaustive global model inventory. Automatic candidate priority uses a transparent capacity/quantization heuristic, then popularity, within fit and actual launch headroom. This is a screening estimate, not a guaranteed best model: the retained best overall is determined only by comparable measured results. `--discovery-repos N` (1–100, default 12) and `--discovery-pages N` (1–10, default one page of 40) tune coverage; incomplete results are reported. Each repo uses at most two bounded 1 MiB header probes for additional architecture metadata. Set `--local-only true` to avoid network discovery. Architecture, declared context and available memory must meet conservative fit checks; actual launch is still the proof.

Downloading new weights is explicit opt-in: `--allow-downloads true --max-model-gib 8 --max-download-gib 8 --max-candidates 1` (GiB limits); optionally use `--min-model-gib N` to screen only models above a chosen storage size. Only public immutable GGUF revisions with publisher SHA-256 are eligible. The acquisition path verifies exact bytes and SHA, checks disk reserve, refuses overwrites and uses a private managed directory. Interrupted transient downloads retain a digest-named private partial; a later retry requests exactly the missing byte range, rehashes the entire artifact and publishes only after the complete SHA and byte count match. Invalid partials or incorrect server ranges are rejected rather than launched. Unknown checksum, split formats, arbitrary remote code and non-GGUF downloads are not accepted. No image downloads or runtime installation happen automatically.

## Safe fit or absolute best / maximum capacity

Choose `--fit-policy safe-fit` (default) or `--fit-policy maximum-capacity` in the UI, TUI or CLI. Safe fit uses conservative weight overhead and reserves at least 2 GiB host RAM and 768 MiB dedicated GPU memory. Maximum capacity uses architecture-aware weights, KV cache, and overhead rather than the conservative coarse bound; retains at least 1 GiB host RAM and 256 MiB dedicated GPU memory; requires complete enough architecture/native context, vocabulary and attention metadata; and rechecks the actual GGUF before launch and memory reserves during the run. Both retain thermal, AC, disk, busy-GPU, time and owned-process checks; a failed load creates an archived failure, not an inflated score. Maximum capacity is not a claim of globally best quality or an automatic hybrid/offload implementation. Adjust explicit min/max-model-size and download budgets for your hardware; the same measured model/config identity remains deduplicated when the fit preference changes.

## Memory ceilings and disk-assisted optimization

The automatic runner has a separate inference memory preference, `--max-memory-gib 8` (default 8 GiB = 8 × 2³⁰ bytes; adjustable in the web and terminal settings). It is not the same as the maximum *file* size or download limit. Both fit policies obey the lower of the configured ceiling and detected available memory after reserves. On a discrete NVIDIA GPU the ceiling applies to dedicated GPU usage, with an independent host RAM reserve; CPU fallback/hybrid inference is not a way to exceed the GPU capacity. On a unified-memory system the ceiling applies to the owned runtime's OS-accounted physical footprint (including lifetime reported high-water), while retaining system memory headroom. The footprint is not a complete sum of every file mapping or a dedicated VRAM reading; macOS pressure, page-outs and swap-outs are separately monitored. The monitor must fail closed rather than assuming missing measurements mean zero. A watchdog is a protective polling mechanism, not a kernel-enforced allocation quota: a single instantaneous allocation or driver fault can still escape sampling. Never deliberately provoke a real out-of-memory condition to test it.

A separate opt-in allows an explicitly chosen existing static n-gram cache file or cold dynamic n-gram lookup cache when the installed engine exposes it and a verified per-file OS limit is available. Each dynamic run starts with a new managed cache and removes it after verified process cleanup; no reuse or hidden persistence. This is a speculative-decoding lookup cache stored on disk; it is **not** SSD-backed GPU memory, OS swap, model-weight streaming, or a guarantee that a larger model will fit. It can require RAM when loaded. The user selects a maximum cache size; the cache is fingerprinted for a distinct benchmark identity and the engine must report compatible options. Leave SSD mode off unless the engine and cache are compatible. Badgr must not modify OS swap, memory settings, drivers, or other services.

```sh
badgr-local enhance automation-config --max-memory-gib 8 --ssd-mode off
# Optional: explicitly select and allow a compatible local static lookup cache
badgr-local enhance automation-config --max-memory-gib 8 --ssd-cache-path /absolute/path/to/cache --max-ssd-gib 0.25 --ssd-mode ngram-cache
# Or bounded cold dynamic cache, if supported
badgr-local enhance automation-config --max-ssd-gib 0.05 --ssd-mode ngram-dynamic
```

Run `badgr-local enhance engines --binary /absolute/path/to/llama-server` for a read-only adapter and installed-optimization capability report. The existing `--binary` preference permits compatible installed llama-server implementations; an engine's supported launch features must be checked before execution. Other engine families need separately validated adapters and memory/storage telemetry. Existing borrowed endpoints and manual native benchmarks do not automatically acquire the same safety guarantees as the owned automation runner.

## Two distinct benchmark modes

- **agent** (default): controlled local inference plus four versioned quick agent cases. Requires verified rootless Podman/cgroup v2 isolation and an existing trusted Python image. Automatic image selection looks for installed Python 3.11–3.13 tags; choose an explicit image if needed. No host code execution fallback. Best means highest strict success rate, then useful tasks per minute in the same scope.
- **inference**: for hosts without supported executable isolation, run three fixed long-generation prompts with one warmup and up to 128 output tokens. No agent tasks, quality scoring or executable tools. Generation speed is observed, not inferred; only full matched 128-token output across all three timed trials with observed native generation timings qualifies for speed ranking. Early-EOS or unavailable timing results remain archived but do not become a winner. These two modes are never ranked together.

Both modes use the guarded owned llama-server process, bounded runtime, thermal/AC/host/GPU checks and cleanup. The guard currently covers a single NVIDIA GPU, Apple Metal unified memory and CPU. Unknown CPU/Metal temperature blocks unattended execution unless the operator explicitly sets `--allow-missing-temperature true`; nothing changes that choice silently. The app does not displace an external model server or bypass GPU occupancy checks.

## Deduplication, retention and history

Full artifact SHA-256 plus machine, runtime version, context, benchmark mode and profile define an attempt's identity. Opted-in cache configurations add the cache content SHA and disk ceiling to the identity. Known completed archive evidence is reused; local files are hashed before execution, and a downloaded artifact is compared using the immutable publisher digest before acquisition. Changed artifacts or genuinely changed benchmark scopes can be measured separately. Completed identities are not replayed by a force run, even after owned model removal. Incomplete attempts use bounded backoff; raw lifecycle/attempt reports remain in SQLite.

- **keep-all** retains managed weights.
- **delete-after-test** deletes only a file newly acquired and owned by this automation system, after complete benchmark execution and cleanup. Never removes pre-existing or user-managed files.
- **keep-best** retains the best comparable model in the active scope and deletes eligible owned completed non-best artifacts. A non-comparable inference run cannot become best. If no comparable result exists, keep files. Changing retention is not retroactive garbage collection; previously deleted models aren't silently reacquired.

Deletion verifies the managed directory, actual path, file type, inode, size, mtime and checksum against recorded ownership. If those checks fail, preserve the file and report a warning. This is weight retention, not result retention: benchmark results, settings, run identities and cycle archives are append-only and unaffected by deleting managed model weights. Status summarizes the most recent 30 cycles; the private database retains all linked records. The read-only results table can paginate archival run records. Review any exported machine details before sharing.

## Verification and limitations

Automation's isolated tests exercise discovery, settings, CLI, clock/cadence, complete and incomplete work, archive/dedup, managed artifact retention, and an actual owned local protocol fixture. They are not evidence of real model throughput. The guarded scheduled workflow separately exercises managed runtime protocol and CPU/CUDA/Metal support. Real automatic download, complete scheduling with user-specific GPU and model combinations, and extended unattended operation require testing on compatible machines. MLX/Ollama endpoints and legacy direct benchmarks remain supported separately; a fully automated acquisition/retention pipeline for those formats is not yet implemented.
