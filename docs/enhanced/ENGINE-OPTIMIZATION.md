# Engine profiles, n-gram optimization and strict CUDA

## Scope and evidence

The workbench separates model artifact, quantization, engine identity/version, decoding strategy and hardware. An installed alternative llama-server-compatible binary can be selected explicitly. A binary must actually advertise required flags and its device list; a familiar name or vendor claim never establishes support. There is no automatic engine install, remote model acquisition through engine arguments, arbitrary launch flag passthrough, or fallback to an unverified engine.

The managed adapter's probe, load and stats records carry the engine profile, actual version if reported, selected optimization, source-cache SHA where available, byte budget and observed cache sizes. Missing information remains unknown. For fair measurements hold target weights, tokenizer, context, quantization, decoding configuration, draft/cache identity and hardware constant; compare baseline against each enabled optimization as separate measured scopes.

## Opt-in n-gram cache

The llama.cpp [server options](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md), [argument definitions](https://github.com/ggml-org/llama.cpp/blob/master/common/arg.cpp) and [speculative implementation](https://github.com/ggml-org/llama.cpp/blob/master/common/speculative.cpp) describe n-gram lookup and optional cache files. Badgr requires the installed executable to advertise `--spec-type` with `ngram-cache` and the appropriate documented lookup-cache flag. The cache is a disk-sourced/persisted lookup structure used in memory during decoding, **not SSD execution of model weights, GPU-memory expansion, or model-specific Engram table streaming**.

- Opt in to the `ngram-cache` optimization. The user selects a byte cap and optionally a previously generated local static cache for the exact model/tokenizer. Static mode copies the specified regular file to newly owned private staging, preserving the original and verifying its SHA-256 when supplied. The immutable local file is bounded by the byte cap.
- Without a static file, the dynamic mode starts cold and uses the documented dynamic cache path. It requires a trusted installed `python3` with POSIX `RLIMIT_FSIZE`; a process-local wrapper sets the hard file-size limit, then replaces itself with the selected engine executable. If the cap cannot be established (including Windows), the option is refused. The engine saves the cache during shutdown; dynamic data is not automatically retained or shared across benchmark runs.
- A private per-run directory is created under the selected cache directory (the final directory may be created, but its parent must already exist). Exactly one cache file is permitted; a directory lock prevents concurrent runs and stale stage accumulation. A 256 MiB free-space reserve and periodic size/free-space guard supplement the hard file cap. After the owned process stops, only its verified stage is removed. Unknown paths, symlinks, unexpected files, failed cleanup and stale locks are blockers, not silent eviction. Existing cache input files are never overwritten or deleted.
- SSD is a storage location chosen by the operator; the implementation verifies capacity and files, not whether the operating system presents a physical SSD. Runtime n-gram index RAM consumption still requires the normal memory watchdog. A byte-capped disk file does not bound the engine's parsed RAM structure.

The current upstream prompt-cache-on-disk option advertises a directory size limit, but upstream explicitly documents a transient overshoot when a new file is saved before eviction. It is deliberately not enabled by the strict byte-cap policy. No system swap, GPU unified-memory spill, expert offloading or kernel/system tuning is enabled. A trusted local executable is required: process-local file limits and owned-directory monitoring are not a sandbox against arbitrary malicious executable code.

## Strict CUDA

On explicit strict CUDA runs, the managed adapter requires one actual CUDA device from the installed binary's device-list section and an explicit supported device flag. It requests GPU layers, disables adaptive `--fit` and lazy on-demand disk tensor reads if those options are actually supported, removes inherited llama.cpp argument environment overrides and CUDA managed-memory opt-in, and does not pass CPU-offload flags. Windows strict CUDA is refused because driver-controlled system-memory fallback is not independently established.

Readiness requires genuine positive CUDA model and KV-buffer allocation evidence plus an explicit complete layer-offload report. Partial offload, host KV or nonmapped host model buffers, explicit allocation/fallback failures, or missing readiness evidence cause the owned process to stop. A CPU-mapped model file view and small CPU compute buffers are not equivalent to active CPU weight spill. CPU tokenization and orchestration remain normal; startup evidence by itself cannot prove every GPU kernel executes without a CPU operation or that a driver can never page memory. Independent runtime memory and host/swap monitoring remains necessary.

## Primary-source roadmap

These are candidate engineering investigations, **not managed integrations or claimed measured speedups**. Installation, offline model selection, exact version, supported artifact format, decoding correctness, hard admission limits, per-process telemetry and cleanup would need independent validation before activation.

| Engine or technique | Upstream capability | Current workbench policy |
|---|---|---|
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | Local CPU/GPU GGUF; native speculative decoding and n-gram lookup | Existing managed protocol; new explicit capped n-gram cache capability probe and strict CUDA evidence |
| [MLX-LM](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/SERVER.md) | Apple unified memory, configurable KV quantization and draft-model API | Existing managed adapter/actual native measurements; draft/cache model admission is not enabled by this extension |
| [Splash](https://github.com/IncoAI/splash) | Apple Silicon M3+ specialized Metal engine and model-specific DFlash2 | Candidate; not an interchangeable llama-server binary, no automatic setup |
| [Sushi](https://github.com/beamivalice/sushi/blob/main/docs/engine-expert-streaming.md) | STQ/EXL3 model formats, expert streaming and [specific n-gram/Engram table handling](https://github.com/beamivalice/sushi/blob/main/docs/usage-streaming.md) | Future explicitly distinct unified-memory profile with verified RAM/SSD budget; not a generic GGUF cache |
| [Colibri](https://github.com/JustVugg/colibri) | MoE GPU/RAM/NVMe tiered inference | Future research only; deliberate host/SSD weight streaming conflicts with strict discrete-GPU-only execution |
| [oMLX](https://github.com/jundot/omlx) | Apple unified-memory continuous batching and persistent SSD KV cache | Candidate; would need explicit disk quota, prompt-data policy, eviction, lifecycle and comparable warm/cold tests |
| [mlx-dspark](https://github.com/ARahim3/mlx-dspark) | Model-paired DSpark/DFlash speculative decoding on Apple Silicon | Candidate; require exact installed target/draft files and agreement tests, never remotely resolve draft weights automatically |
| [ExLlamaV3](https://github.com/turboderp-org/exllamav3) | NVIDIA-accelerated EXL3 model format and native kernels, optional host offload | Candidate; verify hardware/compute capability and prohibit host offload where strict CUDA is required |

| [vLLM](https://github.com/vllm-project/vllm) | PagedAttention and speculative n-gram/draft decoding | Existing generic attached API support only; no managed launch or SSD policy |
| [SGLang](https://github.com/sgl-project/sglang) | Independent KV cache scheduling and speculative decoding | Candidate; no managed runtime or verified memory admission integration |

The engine registry permits registered managed llama.cpp and MLX-LM adapters, existing attached Ollama and OpenAI-compatible APIs, and records the selected variant when explicitly configured. Named roadmap engines are refused for managed launch. Their existing loopback APIs may be benchmarked separately using the generic supported protocol with no assumed engine-specific controls. DFlash, DFlash2, DSpark, MTP and draft models are important potential performance paths, but model-specific drafters cannot be substituted for ordinary local n-gram lookup.

## Validation boundary

Unit tests cover unknown engine/flag refusal, static file SHA and bounded staging, hard local file-size cap using a real synthetic subprocess, stage locking/cleanup, and synthetic HTTP process readiness with full/partial CUDA and host-KV evidence. These tests do not establish GPU performance, real n-gram acceptance rate, model-specific correctness or speed improvements. Actual native engine tests on qualified hardware remain necessary.
