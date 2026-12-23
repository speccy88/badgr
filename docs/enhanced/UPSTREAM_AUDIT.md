# Upstream audit
Audited snapshot `9c7136d03c351e3965018c8ba7a8fc5413ec569f` (Badgr 0.1.0), Apache-2.0. This fork retains upstream history and existing entry points. The public issue API returned no issues at the time of examination; that does not establish absence of private upstream issues. All enhancements are opt-in, independent of the local control-panel gateway.
 
| Component | Existing behavior | Extension approach |
|---|---|---|
| discover.js | GGUF-only Hub discovery; four selected Q4/Q3 quants. Heuristic parameter limits, fixed context 4k, capped listing and popularity/task score shortlist. | New paginated catalog with explicit coverage and fit provenance, not an irreversible change to legacy selection. |
| hfModels.js | Selects GGUF variants for a single repository, including split-file classification. | New catalog metadata/immutable revision, local inventories and native MLX variants; supported runtime is a separate field. |
| modelVariants.js | Memory estimate is a size multiple plus file-size-scaled KV estimate, reserve and fixed buffer. | Architecture-aware attention KV and weight accounting, unknown architecture/metadata explicitly marked uncertain. |
| machine.js | OS/CPU/RAM/storage detection, NVIDIA CSV and Apple detection; no general measured bandwidth. | Extend hardware profiles and clearly separate manual, detected, estimated and measured values. |
| llamaBinary.js and llamacpp.js | Pinned managed binary, runtime discovery and architecture checks, managed model lifecycle. | Keep upstream unchanged; new opt-in engine API and locally owned process lifecycle. |
| benchmark.js / benchmarkCli.js | Cached legacy screening/finalist flow, context 4096 with 8192/16384 tests, local llama.cpp or Ollama. Ranking uses completed subsets. | Preserve existing benchmark. Add independently versioned enhanced results and benchmark levels. |
| taskCheck.js / eval/ | Three-item basic coding check; 30 fixed GSM8K/MMLU/IFEval subset prompts with upstream notices; existing WebAssembly sandbox. | New synthetic suites, independent validators and disposable mission isolation. No comparison with incompatible version scores. |
| shareImage.js | Existing share SVG/HTML visualizations. | Private dashboard and report exporters from persisted versioned observations. |
| server.js / ui.html | Local model gateway, UI, skills and optional hosted behavior. | Separate loopback-only read-only benchmarking dashboard; no invocation of cloud-fallback or gateway skill routes. |
| badgr-cli | Existing `benchmark` delegates to badgr-local. | New `enhance` routes to the same local package. Legacy CLI remains. |

References (design only, not copied code): [llmfit compatibility](https://github.com/AlexsJones/llmfit/blob/main/docs/how-it-works.md), [llmfit measured benchmarking](https://github.com/AlexsJones/llmfit/blob/main/docs/benchmarking.md), [MLX-LM benchmark](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/BENCHMARKS.md), [MLX-LM server](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/SERVER.md), [VRAM Ladder GPU pages](https://vramladder.com/gpus/). Separate weight fit from execution path, let actual local measurements replace estimates, use explicit context and performance measurement grids, and show hypothetical fits as estimates. The existing benchmark's dataset licenses remain in `src/eval/NOTICE.md`.
