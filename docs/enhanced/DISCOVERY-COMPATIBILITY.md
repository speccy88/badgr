# Enhanced discovery and compatibility

## Upstream audit

Badgr upstream commit `9c7136d` (initial source inspected). Its original discovery is optimized for a short recommendation list: first-page GGUF Hub queries, popularity/category ranking, parameter filters, Q4/Q3 preferences, and no loading of split GGUF files. The original `modelVariants.js` budgets the greater of free RAM or the best GPU and uses estimated KV bytes proportional to weight file size. That is preserved for the legacy workflow, not represented as architecture-aware validation.

Hermes Agent's MIT-licensed public source was inspected at `e3106c215254ddec80c88c52dde637a1b1d1a0a1`, especially `hermes_cli/local_runtime/{estimator,gguf,hf_browse,hardware,context_policy,catalog}.py` and its curated catalog. Useful concepts are layered attention shape, explicit recurrent state, quantized cache byte accounting, separate host and device budgets, actual runtime detection, bounded metadata discovery, model companions versus complete split weights, and treating runtime launch/telemetry as authoritative. This module is an independent JavaScript implementation; it does not embed Hermes code, measurements, catalog data, OAuth configuration, or implementation constants. No new dependencies.

## Discovery

```js
import {discoverModels} from './enhanced/discovery.js';
const catalog = await discoverModels({
  query: 'instruct',
  formats: ['gguf','mlx'],
  repositories: ['example-org/example-model-GGUF'], // optional explicit entry
  maxPages: 2, pageSize: 50, maxRepos: 12,
  // Set localRoots and mlxRoots to directories explicitly chosen by the operator.
  localRoots: [], mlxRoots: [], ollamaRoots: [],
  // Optional Hugging Face metadata cache file; not stored in Git.
  // metadataCachePath: '/path/to/private/cache.json',
  // since: '2026-01-01T00:00:00Z',
  enrichBaseConfig: true,
  // Explicit opt-in to bounded Range requests for per-variant GGUF headers:
  enrichGgufHeaders: false
});
console.log(catalog.variants, catalog.sources, catalog.errors);
```

- Hub discovery follows pagination links, bounded by user-configured limits. Sorting by last modification does not impose minimum stars/downloads or hardcoded model-family filters. An explicit search or repository list is supported. Source metadata records whether a scan was incomplete.
- The per-repo endpoint resolves the immutable SHA when available; artifact URLs are pinned to that SHA. Discovery only fetches metadata, not weights. Optional header reads request up to a configured ceiling and require HTTP 206 with a matching Content-Range. Redirect destinations are limited to Hugging Face artifact domains.
- Tree pagination groups all GGUF/safetensors shards, verifies expected contiguous part indices and known nonzero sizes, marks incomplete groups instead of silently using one part, and excludes standalone projector/draft/adapter names. Auxiliary multimodal/projector weights are not yet priced: an actual multimodal run must estimate those independently.
- Quantization names come from filenames or declared config bits; unknown names stay unknown. MLX tags and explicit roots distinguish MLX from generic safetensors/GPTQ. A config may lack required dimensions; optional base-config metadata is explicitly labeled as such and may differ from the quantized artifact.
- Local scanning takes explicit roots (including Hugging Face snapshots, LM Studio model folders, MLX folders). It does not follow external symlinks; internal cache blob symlinks are allowed. File identity deduplication uses realpaths. Local invalid GGUF headers are marked unusable, not successful loads. It cannot prove a nonzero file with valid metadata is fully downloaded without weight checksum/index validation.
- Installed Ollama models are queried through the loopback API with no embedded credentials, or through an explicitly configured `ollamaRoots` models store containing manifests and blobs. Manifest parsing verifies blob path containment and size against the manifest, reads only bounded GGUF metadata, counts model and auxiliary layers, and marks missing or incorrect-size blobs incomplete; SHA256 values are declarations, not recomputed full-weight hashes. Explicit custom provider functions can contribute normalized rows. The remote Ollama library, arbitrary model runtimes, model-card semantic interpretation and full SHA256 verification are not implemented here. Provider rows and data are descriptions, never model-repository code.
- `metadataCache` is a bounded caller-owned map; `metadataCachePath` optionally stores that metadata with mode 0600, TTL, atomic rename. Cache is optional, private and no model weights are persisted; `since` filters available listing modification dates. A truncated/cached listing is not a complete proof of all models. For exhaustive incremental use, advance a cursor or date only after its source reports complete. Network failures and provider errors are retained.

## Hardware

```js
import {detectHardware} from './enhanced/hardware.js';
const profile = await detectHardware({diskPath: '.', llamaBinary: 'llama-server'});
```

The profile is timestamped and versioned. Node OS/OS-specific telemetry reads physical RAM, Linux MemAvailable (including reclaimable page cache), macOS conservative vm_stat pages, Linux lscpu cores/instructions when present, NVIDIA total/free/used VRAM, driver, PCIe link, temperature/power, Apple unified GPU and detected PCI GPU vendor names, and disk free capacity. Unknown values are null, not fabricated. GPU acceleration probe uses llama-server's actual device listing. An installed runtime alone does *not* establish architecture support, GPU residency or no CPU fallback.

AMD/Intel/Vulkan enumerations are experimental: device names are not adequate to infer memory, bandwidth or acceleration. No memory bandwidth, storage throughput, PCIe bandwidth, thermal throttling or multi-GPU interconnect microbenchmarks are claimed in this module. Pass manually entered hypothetical hardware as a separate source, never label it measured.

## Compatibility

```js
import {estimateCompatibility,estimateContextLadder} from './enhanced/compatibility.js';
const sample = {
  format:'gguf', weightBytes: 4*2**30, complete:true,
  shape:{architecture:'llama',layers:32,hiddenSize:4096,
         attentionHeads:32,kvHeads:8,keyHeadDim:128,valueHeadDim:128,
         contextLength:32768}
};
const estimate=estimateCompatibility(sample,profile,{runtime:'llama.cpp-cuda',contextTokens:8192});
const ladder=estimateContextLadder(sample,profile,{runtime:'llama.cpp-cuda'});
```

The shape is populated from a bounded GGUF metadata reader or config JSON. Dense/GQA/MQA cache calculation is:

```
sum(layer cache tokens * KV heads * (key head dimension + value head dimension) * bytes per element) * concurrency
```

If KV heads are missing the known query-head count is a conservative upper bound; if other shape information is absent, the estimate is unavailable. Cache types F16, BF16, F32, Q8_0 (34/32 bytes per element), Q4_0 (18/32 bytes per element) are priced independently for K and V via `cacheTypeK` and `cacheTypeV`; quant block dimensions are checked. Runtime-specific activation constraints and actual quantized cache flags must still be validated by the adapter. Sliding-window memory is capped only for an explicit layer pattern and `respectSlidingWindow:true`; otherwise full attention is priced. Recurrent layers require an explicitly supplied state budget; hybrid architectures without the necessary information are not guessed. The estimator uses all stored weight bytes, including MoE experts; active parameter count does not reduce resident footprint.

Runtime overhead is an **uncalibrated estimate** of 1 GiB plus 5% of weight size and, if vocabulary is known, the explicit microbatch logits estimate. A separate uncalibrated scenario range (not a confidence interval) gives low and high overhead assumptions; the default point uses worst-case microbatch logits. The caller can replace the point using measured/calibrated runtime overhead. Do not blindly subtract a sampled NVML peak from a summed process RSS or unified-memory measurement. Separate GPU and system reserves are configurable. Unified memory is counted once, not added to VRAM. Hybrid splitting and aggregate multi-GPU memory require explicitly declared backend capability; the allocation remains advisory because tensor granularity, CPU-mapped buffers, cache placement, allocator fragmentation, PP buffers, model-specific graph and OS pressure can invalidate it. Swap and storage-backed weights are not counted.

`placement` means estimated physical feasibility given supplied runtime capabilities. `status` additionally checks runtime existence, file format, declared model architecture, completeness and native context. The default without architecture evidence is insufficient information, even if memory arithmetic fits. Backend adapters can supply verified per-runtime supported architecture lists or an explicit `verifiedRuntime:true` after a compatible load. No launch guarantee is made. Missing context shape may still allow incompatible files to be identified but cannot establish a memory fit. Runtime-unsupported and insufficient memory are separate.

If an actual memory-bandwidth figure is supplied, a dense model may get a *theoretical weight-bandwidth roofline*; it is not estimated observed generation performance and prompt speed remains unavailable without calibration. Actual benchmark results, confidence ranges, energy and prediction error should be handled by the measurement and statistical layers. See tests for the numeric GQA check (32 layers, 8 KV heads, 128-dimensional K and V, 8192 tokens, F16 = exactly 1 GiB).

## Test

Run the independent tests from this directory using Node's built-in test runner:

```sh
node --test discovery.test.js
```

Fixtures simulate Hub pages, an HTTP 429, valid/invalid range responses, split files, MLX mapping, local cache and incomplete models, and GPU/UMA/CPU/hybrid budgets. Test observations must not be presented as benchmark performance. Successful independent tests are necessary but not sufficient for real-model runtime validation.

## Live metadata smoke check

A bounded Hugging Face search of Qwen2.5-0.5B-Instruct (GGUF/MLX filters, one page each, max two repositories processed) returned 20 variants, seven candidate repositories, valid continuation links, zero discovery errors. This is intentionally incomplete, not an assertion of exhaustive coverage. The official GGUF repository SHA was `9217f5db79a29953eb74d5343926648285ec7e67`; its Q4_K_M artifact is 491,400,032 bytes. A source model config retrieved from the pinned base-model SHA gave 24 layers, 14 query heads and two KV heads. The Hub context metadata said 8192; a separately verified HTTP 206 Range read of exactly 1 MiB returned a valid partial GGUF header showing 32768. The bounded parser correctly marked the header incomplete because later tokenizer metadata exceeded the cap. This is why exact header metadata, where present, takes precedence over registry summaries. No complete model weights were acquired.

`compareMeasuredFootprint` consumes a context-matched, fully GPU-resident dedicated-device-memory delta (peak minus baseline). It returns signed absolute/percentage error, residual overhead and scope caveats; a sampled peak is a lower bound, not an exact peak. It rejects mismatched context or unified/RSS metrics. Calibrate on matched, repeated observations at multiple contexts, evaluate on held-out contexts and architectures, and keep model load logs as ground truth.

For experimental, scoped calibration, pass a stable artifact ID, exact runtime build ID, hardware profile ID, K/V cache types, flash-attention state, batch, microbatch and concurrency. Each sample must have these same settings and a matched `compareMeasuredFootprint` observation. `buildOverheadCalibration(scope, samples)` stores residual overhead observations after removing file weights and estimated KV. `predictCalibratedFootprint(estimate, calibration, scope)` refuses to extrapolate outside the observed context range or reuse a calibration on another scope. For reporting a held-out test only, explicitly allow `{diagnosticExtrapolation:true}`; the result is labeled diagnostic, not safe sizing. The padded value is a heuristic and the generic conservative planner is unchanged. Use replicated, matched measurements at multiple context lengths and independent held-out evaluations before adopting a calibrated model.
