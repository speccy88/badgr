# Local runtime adapters

The enhanced runtime modules are dependency-free ESM (Node.js ≥ 20.10). They do not replace the existing Badgr/Ollama or managed llama.cpp workflow. Native runtime installation is a prerequisite; this code does not install binaries or fetch weights automatically.

## Backends and capabilities

| Adapter kind | Transport and lifecycle | Configuration |
|---|---|---|
| `llama.cpp` | Existing loopback OpenAI API, or an owned private llama-server when modelPath is set | Managed launch flags detected from the installed binary |
| `llama.cpp-cuda`, `llama.cpp-metal`, `llama.cpp-cpu` | Same protocol; managed GPU variants require that the selected accelerator appears in `--list-devices`; CPU forces zero GPU layers | Context, GPU layers, threads, batches, KV formats, flash attention, tensor splitting and no-mmap when supported |
| `llama.cpp-vulkan`, `llama.cpp-rocm` | Experimental device-specific variants, not proof of successful acceleration | Explicitly validate backend and flags |
| `mlx` | Existing MLX-LM OpenAI-compatible server, or owned `mlx_lm.server` bound to loopback with local model directory | Supported MLX server launch flags, detected from installed help |
| `ollama` | Native Ollama JSON-lines API; installed model roster verified, ordinary external daemon left running | num_ctx, num_gpu, num_thread, num_batch, top_k; request sampling/think settings |
| `openai`, `lm-studio`, `vllm`, `tensorrt-llm` | Existing local OpenAI-compatible endpoint; explicit transport adapter, not a native loader | Standard request parameters, no process tuning |
| Borrow upstream `llama.cpp` instance | Wrap Badgr's LlamaCppRuntime object via `runtime` option; does not replace another already-loaded model | Process tuning unavailable through the original runtime interface |

An endpoint on loopback can itself proxy a remote service: HTTP protocol success does not prove local GPU compute. Only use endpoints you own and know are local. Ollama cloud-suffixed names and remote host metadata are refused. No unauthenticated public listener is created, redirects are refused, and an explicit one-use random API key protects managed llama-server. MLX-LM commonly lacks native API authentication; its owned server binds loopback only. Shared computers with untrusted local processes should isolate it separately. Model loading requires an absolute existing local artifact; managed MLX refuses config.json with auto_map and does not opt into remote-code execution.

Example using the modules from ESM:

```js
import { createBackend } from './runtime.js';
import { benchmarkBackend, tuneBackend } from './tune.js';

const options = {
  kind: 'llama.cpp-cuda',
  binary: '/path/to/llama-server',
  modelPath: '/path/to/local/weights.gguf',
  model: 'local'
};
const config = { contextTokens: 4096, gpuLayers: 99, threads: 4 };
const result = await benchmarkBackend(createBackend({...options, config}), {
  config, repetitions: 3, warmups: 1,
  maxTokens: 128, seed: 42,
  requestSettings: {temperature: 0.2, top_p: 0.95, top_k: 20, thinking: false}
});
console.log(JSON.stringify(result, null, 2));
```

The matching GPU process is stopped only when started by the managed adapter. A pre-existing upstream runtime model is left active. Borrowing upstream, actual load/unload requires `allowManagedLoad`/`allowUnload` flags. A shared Ollama model that was already loaded will not be tuned/reloaded or unloaded. Ollama tuning requires explicit `allowUnload: true`; run against an isolated daemon or confirm no competing clients use that model. Existing external services are never restarted or uninstalled. For an attached OpenAI-compatible endpoint, use `await backend.load(<exact model ID>)` to resolve the reported catalog before generation.

```js
const api = createBackend({
  kind: 'openai', model: 'exact-local-model',
  baseURL: 'http://127.0.0.1:8080/v1',
  apiKey: process.env.LOCAL_ENDPOINT_API_KEY
});
const {models} = await api.probe();
await api.load(models[0]);
const result = await api.generate({
  messages: [{role:'user', content:'Output only the number 12.'}],
  maxTokens: 32, timeoutMs: 30000
});
```

Never put actual credentials into JSON result records, commits or configuration examples. The managed launch command replaces the generated API key with a placeholder. Native model paths and hardware data may be private; keep real run records local.

## Measurements

- Protocol-native `usage` token counters are preferred. For llama.cpp, actual `timings.prompt_n/predicted_n` and native phase durations are used to calculate phase throughput; cached prompt usage and evaluated token counts are recorded separately. For Ollama, actual `prompt_eval_count/eval_count` and nanosecond durations are used. No word or character count is treated as token count.
- `ttftMs` means time from request start to first visible text, reasoning delta or tool-call delta, including network/server queueing. It is not timestamp of an unobservable internal token. Stream frames can contain multiple tokens, so per-token latency distributions are unavailable; native mean decode milliseconds per evaluated token is available when a runtime reports both values.
- `generationTokensPerSecond` and `promptTokensPerSecond` are based on native phase clocks only. `endToEndOutputTokensPerSecond` includes transport, prompt and decode time. Unsupported values are JSON null, never zero or synthetic measurements.
- Residency labels are reported evidence: llama.cpp startup line reporting actual offloaded layer counts; Ollama's `/api/ps` size_vram/size; otherwise unknown. The `--list-devices` output establishes reported device capability, not utilization or residency; verify with independent telemetry. MLX unified memory is not measured by guessing a process's GPU residency.
- The benchmark result retains each attempted case with its seed, strict outcome, infrastructure/model failure classification, usage and timings. Timeouts during an inference stream count as model attempts unless the run itself was cancelled. Startup/network failures remain infrastructure failures. No automatic retries hide model errors. Warm-ups and startup are separately reported.
- `peakSampler` in the runner accepts an explicit `sample()` callback returning byte counts; use a trusted hardware telemetry provider. Unsupported samples remain null. System-wide memory and per-process memory should be labeled by the caller; don't compare them as identical.

### Native standardized benchmark

`runLlamaBench({binary,modelPath,gpuLayers,threads,...})` invokes installed llama-bench, defaults to pp512 and tg128 with three repetitions, parses its actual JSON, preserves native samples and summaries, and requires both phases. No model download. Requested GPU layers are not actual residency. Use independent telemetry to validate GPU offload. CPU mode sets zero GPU layers. Installed flags are validated before invocation.

### Optimization

```js
const tuned = await tuneBackend({
  backendOptions: options,
  grid: {contextTokens:[4096,8192],gpuLayers:[99],threads:[2,4]},
  objective:'generation-speed', repetitions:3, maxCandidates:12,
  maxStages:3, maxRunMs:600000
});
```

Only exposed controls can be tuned. The search cap is enforced before any candidate launch; oversized Cartesian grids are refused rather than silently pruned. Each stage runs candidates in seeded order on the same fixtures with matched seeds, records all rows including failures, and retains the top half for the next stage. The selected configuration and initial baseline are independently measured on held-out cases using a distinct seed. `heldOutImproved` is null when the measured objective is unavailable and never implies statistical significance. The first grid combination is the explicit baseline. Failed candidates are not selected. Objectives supported: native generation speed, TTFT, correct tasks/minute, strict success, measured peak RAM or VRAM (the latter requires a sampler; otherwise no recommendation). Energy, maximum context and speculative decoding require future runtime-specific measurement and controls; they are not faked. Users can specify other supported runtime values in config; experimental model families may reject particular KV types or flags even when the binary advertises them. Such failures are retained.

Statistical utilities: measured sample mean, sample SD, linear P50/P90/P95, Wilson rate intervals, exact two-sided McNemar for paired boolean outcomes, Holm correction. No cross-suite mixing of results. The tiny default `runtime-smoke-v1` dataset is original synthetic runtime validation, not a comprehensive intelligence benchmark or recovered historical benchmark; the separately versioned agent and intelligence modules provide those evaluations.

### Tests and limitations

`node --test tests/*.test.js` covers streamed SSE/NDJSON, token reporting, protocol failures, tool argument assembly, local endpoint restrictions, Ollama owned unloading, advertised flag checks, native pp/tg JSON translation, statistical known values and bounded search using a mock adapter. Unit tests are protocol fixtures and do not count as physical benchmark results. Mac Metal/MLX and Athena CUDA hardware measurements must be recorded separately by the hardware validation owner. Version differences in MLX/llama.cpp may require explicit `includeUsage: false` when an attached API does not accept stream_options; token counts then stay null unless the runtime actually returns them. Apple Silicon unified memory/energy sampling, robust multi-GPU empirical telemetry, actual streaming usage support across all MLX versions, vLLM/TensorRT-LLM native lifecycle and automatic speculative decoding remain unverified or planned.

API references: llama.cpp's existing Badgr `llamacpp.js` runtime and llama-bench command help; Ollama's native API endpoints and documented nanosecond counters; MLX-LM server command help and standard local OpenAI chat interface. The implementation is original, inside the upstream project's Apache-2.0 license, and does not copy external runtime source.

### Native MLX-LM phase measurement

`runMlxNative({python,modelPath,promptTokens:512,generationTokens:128,repetitions:3})` calls the original bundled Python harness with the user's installed MLX-LM interpreter, requiring an existing local directory and forcing Hugging Face/Transformers offline mode. It uses `mlx_lm.stream_generate`'s real GenerationResponse token counters, rates and reported peak memory; its synthetic inputs are deterministic numerical token IDs and distinct per repetition. EOS is respected rather than forced off: rows whose requested lengths don't match actual lengths are retained, but omitted from the matched throughput summary. This native combined prefill + generation workload is **not identical** to separate llama-bench pp512 and tg128 phases; compare with that methodological difference visible. No arbitrary remote code, downloads or fabricated telemetry. Local server mode uses the explicit configured local model (the legacy server's default_model mapping), not the first unrelated model in a cache listing.

Primary references: [MLX-LM server](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/server.py), [MLX-LM native benchmark](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/benchmark.py), [MLX-LM loader](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/utils.py), [MLX-LM API docs](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/SERVER.md). Ollama native API reference: https://docs.ollama.com/api/chat. llama-bench options: https://github.com/ggml-org/llama.cpp/tree/master/tools/llama-bench.

**CPU baseline correction from physical testing:** zero GPU model layers (`-ngl 0`) alone is not CPU-only; llama.cpp may still execute operations or allocate KV on the GPU. Strict native CPU mode now also requires and passes `-dev none -nkvo 1 -nopo 1`; managed CPU mode requires `--device none --no-kv-offload --no-op-offload`. Missing flags fail closed rather than advertising a contaminated CPU number. Startup logs only establish reported weight residency; physical telemetry is still needed. The earlier generic native CPU setting without these flags must not be compared as a true CPU baseline. Native bench also supports advertised flash-attention and KV cache types.
