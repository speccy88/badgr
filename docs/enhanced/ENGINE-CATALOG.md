# Versioned upstream inference engine catalog

Snapshot reviewed 2026-12-25. This source-only registry supplements, not replaces,
the existing `engine-profile.js` and `engine-inventory.js` adapters.
Every requested 34 project was inspected at its actual verified default-branch
commit, with an additional four primary-project entries and one generic attached
transport entry (39 entries total). No third-party source was executed or installed.
No new runtime, hardware benchmark, or model/engine compatibility is claimed.

- 38 project revisions and commit timestamps are pinned, with primary README and
  license evidence where available. The exact GitHub `/releases/latest` lookup
  resolved to 30 tagged release pages; eight did not resolve to a stable tag.
  Seven exact release publication timestamps were separately verified from
  GitHub's release API; the other publication dates are null. A branch commit date
  is **not** a release publication date. A missing latest stable release does
  not mean a project has no releases, tags, packages, or development builds.
- The catalog is declarative. `declared` arrays record documented capabilities
  that can be used to prioritize investigation; missing evidence is unknown,
  never an affirmative incompatibility or admission. The catalog's
  `status: documented` is documentation review, not installation/readiness.
- Executable or package names are **read-only inventory hints** only. A
  matching name, package version, release, backend label or API does not prove
  exact executable identity, model support, full residency, instruction set,
  or safe launch. No upstream install commands are executable configuration.
- `category`, `independence` and `underlyingEngines` distinguish native engine,
  modified fork, wrapper/orchestrator, framework, kernel library, storage plugin
  and protocol transport. A derivative can be benchmarked independently as a
  *profile*, but is not evidence of an independent implementation lineage.
  Preserve underlying engine/version, exact configuration and workload; never
  duplicate or combine observations across different protocols.
- License labels summarize repository-level evidence, not legal clearance for
  downloaded weights, binaries, dependencies, redistribution, or license
  exceptions. Halogen's EULA, TensorRT-LLM's component-specific terms and
  lfm3-metal's unverified license need separate review.
- The latest upstream release/version is a discovery lead. A pinned tested
  version can remain preferable. Compare real matched guarded tests, not dates,
  stars or upstream marketing throughput. No benchmark values are in the seed.

## Evidence-backed registry

Each project link is the exact immutable reviewed revision. The source module
contains the pinned README, license, release and corroborating documentation
URLs. Opinions and operating restrictions in the final column are conservative
Badgr investigation guidance, not measured facts about a host.

| Project | Classification | Underlying engine/component | Project license | Observed latest tag | Key evidence and caveats |
|---|---|---|---|---|---|
| [llama.cpp](https://github.com/ggml-org/llama.cpp/tree/237d04487aef89b40e1b564bda5843308ac71b48) | engine / native | — | MIT | [v1.2.0](https://github.com/ggml-org/llama.cpp/releases/tag/v1.2.0) | Native C/C++ engine. Current Badgr owned adapter only; build-specific backend/ISA and strict residency evidence required. No automatic disk cache spill. |
| [ik_llama.cpp](https://github.com/ikawrakow/ik_llama.cpp/tree/0a394f92f9a8c0d73fad6e900faef6ead4791131) | fork / derived | llama.cpp | MIT | Unresolved | Fork with distinct quant kernels, not a second independent lineage. Maintainers support AVX2+ or ARM NEON CPU and CUDA Turing+; AVX-only x86 and other backends are not maintained. GPU host initialization still unverified. |
| [KoboldCpp](https://github.com/LostRuins/koboldcpp/tree/e44117d70a35033d38ba231ba7930f167ead5358) | wrapper / derived | llama.cpp | AGPL-3.0 | [v1.127.1](https://github.com/LostRuins/koboldcpp/releases/tag/v1.127.1) | llama.cpp-derived packaged runtime with UI/API. Old-PC binaries are distinct versions, not proof of AVX-only GPU behavior. AGPL obligations need review before redistribution. |
| [ExLlamaV3](https://github.com/turboderp-org/exllamav3/tree/4a6d9e2255f475bad2dee41a3e07c7e6783f3733) | engine / native | — | MIT | [v1.7.5](https://github.com/turboderp-org/exllamav3/releases/tag/v1.7.5) | Turing SM75+ CUDA 12.4+; AMD RDNA gfx10+ ROCm 10 (wave32, not CDNA). PyTorch build/CPU ISA, exact EXL3 weights and full-device residency still unverified. CPU offload not authorized by strict discrete guard. |
| [mistral.rs](https://github.com/EricLBuehler/mistral.rs/tree/3de766de0d2742f8362eef532d76f2be354bf9aa) | engine / native | candle | MIT | [v0.9.5](https://github.com/EricLBuehler/mistral.rs/releases/tag/v0.9.5) | Independent Rust serving runtime using Candle components. Current official CUDA prebuilts exclude Turing SM75; don't infer source build support. macOS arm64 Metal wheels documented; exact build/model, memory pool and tool evidence required. |
| [MLC LLM](https://github.com/mlc-ai/mlc-llm/tree/f84d991c7da97a210af740e670f451b01662f5e1) | engine / native | — | Apache-2.0 | Unresolved | TVM-compiled model/runtime deployment; not GGUF interoperability. Match compiled artifact, target GPU and runtime ABI; compiler/build and device-memory bounds unverified. |
| [BitNet](https://github.com/microsoft/BitNet/tree/0b341e582afbf9e1011f24744b554c96a3477eb5) | fork / derived | llama.cpp | MIT | Unresolved | Specialized 1.58-bit trained model kernels and llama.cpp lineage; ordinary 4-bit/1-bit post-training quants are not automatically BitNet. CPU ISA and CUDA support for exact build must be proven. |
| [MLX](https://github.com/ml-explore/mlx/tree/74900b90026b982020284b6529e957e1c2d3fb18) | framework / component | — | MIT | [v0.33.0](https://github.com/ml-explore/mlx/releases/tag/v0.33.0) | Array framework, not standalone LLM server. Apple Silicon Metal and Linux CPU/CUDA documented; no claim that each downstream MLX app supports CUDA or exact Intel ISA. |
| [MLX-LM](https://github.com/ml-explore/mlx-lm/tree/bd0c171d51c5791b9640688ae23b915cf3fdf4b5) | engine / native | mlx | MIT | [v0.32.2](https://github.com/ml-explore/mlx-lm/releases/tag/v0.32.2) | Native MLX text inference family; existing Badgr managed manual adapter, not an automatic remote install. Apple Silicon and model-specific converted weights; memory limit/thermal/swap guard required. No inference speed claim. |
| [oMLX](https://github.com/jundot/omlx/tree/dca25f1d6b5a893ea03c25af6f0dd971508b0a38) | wrapper / derived | mlx, mlx-lm | Apache-2.0 | [v0.8.9](https://github.com/jundot/omlx/releases/tag/v0.8.9) | Apple Silicon M1–M5, macOS 15+, Python 3.11–3.13 documented. MLX-based serving with custom kernels and disk KV persistence; hard quota and cold/warm comparison required, not a separate engine lineage. |
| [Sushi](https://github.com/beamivalice/sushi/tree/eb7412894ccf973c4fb05782a63f5182f25c0078) | engine / native | — | MIT | [v1.11.2](https://github.com/beamivalice/sushi/releases/tag/v1.11.2) | Current README explicitly native zero-MLX Cooler engine (detached mlx-serve fork); specialized STQ and EXL3-Affine packs. Published 16GB example uses >8GiB resident weights and system limit changes: not admitted under existing 8GiB guard. SSD streams need separate explicit policy. |
| [Splash](https://github.com/incoai/splash/tree/4250b8664936b2cfb21d556bea517c9dfe1961a8) | engine / native | — | Apache-2.0 | [1.9.1](https://github.com/incoai/splash/releases/tag/1.9.1) | Publisher requires Apple M3+ and macOS 26.4+ for supplied application, supported model-specific kernels and drafters. M2 excluded by documented minimum; no automatic install or performance estimate. |
| [vLLM-MLX](https://github.com/waybarrios/vllm-mlx/tree/b3aa7e06451daf81b11077bdf59036404d582929) | wrapper / derived | mlx | Apache-2.0 | [v0.7.0](https://github.com/waybarrios/vllm-mlx/releases/tag/v0.7.0) | vLLM-style server implemented with MLX Metal (not CUDA vLLM). M1–M5 documented; exact cache quotas, memory guard, tokenizer and adapter needed. |
| [MLX-VLM](https://github.com/Neywa-Labs/mlx-vlm/tree/a1d023773434adafc01e065689e3ad566d53497d) | engine / derived | mlx | MIT | [v0.8.6](https://github.com/Neywa-Labs/mlx-vlm/releases/tag/v0.8.6) | MLX multimodal model stack, Apple Silicon and Linux/WSL2 CUDA12 paths described. Requires exact supported model/projector, framework/kernel version and modality protocol; text-only leaderboard not pooled. |
| [EXO](https://github.com/exo-explore/exo/tree/a60b95698ca81737d367443674dd5563cbc9559b) | distributed-orchestrator / orchestration | mlx, mlx-lm | Apache-2.0 | [v1.0.71](https://github.com/exo-explore/exo/releases/tag/v1.0.71) | Uses MLX/MLX distributed. Apple app needs macOS15.1+, RDMA over Thunderbolt macOS26.2+. Per-node resource limits, network coordination and exact matched versions required; cluster observations are separate. |
| [vLLM](https://github.com/vllm-project/vllm/tree/e200427bbc3f7a93bd69f3ca51b1df49431087f6) | engine / native | — | Apache-2.0 | [v0.35.0](https://github.com/vllm-project/vllm/releases/tag/v0.35.0) | Current official CUDA docs CC7.5+, but wheel/PyTorch host ISA, CUDA ABI, model/kernel and KV allocation still require validation. Apple Metal plugin uses MLX; not native CUDA vLLM. Do not infer AVX1 host viability. |
| [SGLang](https://github.com/sgl-project/sglang/tree/d2f2828c11263e10e13169222cf6ef4ff02d87be) | engine / native | — | Apache-2.0 | [v1.0.1](https://github.com/sgl-project/sglang/releases/tag/v1.0.1) | Publisher documents multiple accelerators including Apple via Metal/MLX. Current CUDA path uses Torch/CUDA13; no verified SM75+AVX-only host proof. Apple plugin/backend identity must be recorded separately. |
| [DeepInfer](https://github.com/deepseek-ai/DeepInfer/tree/cdd32f0ce5827ccdb817745d961d27c5353ec61e) | engine / native | — | Apache-2.0 | Unresolved | Official offline core release for DeepSeek V4 family; currently SM100 NVIDIA or Ascend 950 hardware, CUDA>=13.2. Complete production serving components not all included. Turing and Apple M2 not supported by published lanes. |
| [TensorRT-LLM](https://github.com/NVIDIA/TensorRT-LLM/tree/e69dddc332fde469df3a737cd090e9b65ba7f3e8) | engine / native | — | Apache-2.0 with NVIDIA component-specific terms | [v1.3.0](https://github.com/NVIDIA/TensorRT-LLM/releases/tag/v1.3.0) | CUDA-focused engine with model-specific kernels and runtime bindings. Current source contains Apache-2.0 plus restricted NVIDIA component license terms; exact compute capability/CUDA and redistribution review needed, no Turing support inference. |
| [LMDeploy](https://github.com/InternLM/lmdeploy/tree/a3549530363aec4435458758d7ca4d17d7339ac4) | engine / native | — | Apache-2.0 | [v0.18.0](https://github.com/InternLM/lmdeploy/releases/tag/v0.18.0) | TurboMind and PyTorchEngine are distinct runtime variants to record. CUDA12.8 wheels documented; supported quant/kernels, CPU ISA and full GPU residency on Turing unknown. |
| [colibrì](https://github.com/JustVugg/colibri/tree/3f367b9bd0b426db1856948c0df94219e1b1a0b7) | engine / native | — | Apache-2.0 | [v2.4.0](https://github.com/JustVugg/colibri/releases/tag/v2.4.0) | Pure C model-family-specific engines; GGUF compatibility strictly enumerated in pinned docs. CPU/GPU/disk expert streaming not allowed by current strict full discrete residency; publisher cites 22GB free for smallest setup. Future separately guarded tiered policy only. |
| [KTransformers](https://github.com/kvcache-ai/ktransformers/tree/ae67a6b0d5b55a13d557dcd6ee5a8af20e8b7876) | engine / native | — | Apache-2.0 | [v0.7.3](https://github.com/kvcache-ai/ktransformers/releases/tag/v0.7.3) | Heterogeneous CPU/GPU model expert scheduling, kernels AVX2/AVX512/AMX; AVX-only host excluded by documented optimized CPU lanes. CPU/disk weight spill is not current strict discrete GPU mode. |
| [Halogen Flash Server](https://github.com/peonist-ai/halogen-flash-server/tree/bf37bb2dc55c972c9c4783968f5e1ab6954e3f85) | engine / native | — | Custom EULA | Unresolved | Specialized AMD Strix Halo and model-family runtime, NPU small models documented. Repository has custom EULA, not established OSI open source; no install/redistribution until license and exact device/backend reviewed. |
| [Ollama](https://github.com/ollama/ollama/tree/74d2531df97827c4dad9e3fd1d4954eadd41d9c4) | wrapper / derived | llama.cpp | MIT | [v0.40.26](https://github.com/ollama/ollama/releases/tag/v0.40.26) | Model/server manager with historical llama.cpp and backend-specific internals. Need actual selected backend and artifact identity; no double count. Official GPU docs include NVIDIA CC5.0+ with driver constraints; no managed launch proof by endpoint alone. |
| [LocalAI](https://github.com/mudler/LocalAI/tree/48402cb9c9f0f31bb2b4cd65fb1667ccb736edb5) | wrapper / orchestration | llama.cpp, vllm, mlx | MIT | [v5.3.1](https://github.com/mudler/LocalAI/releases/tag/v5.3.1) | Pluggable multi-backend service, not distinct LLM executor by itself. Identify selected backend/exact version/model; disable automatic downloads until authorized. |
| [llama-swap](https://github.com/mostlygeek/llama-swap/tree/38665b557c958677764853162c983c55ec07ce8e) | wrapper / orchestration | llama.cpp, ik-llama.cpp, vllm | MIT | [v286](https://github.com/mostlygeek/llama-swap/releases/tag/v286) | Proxy/model process manager, not a new inference engine. Containers bundle different upstream engines; record actual underlying executable and exact lifecycle, not proxy label. |
| [tinygrad](https://github.com/tinygrad/tinygrad/tree/79b30461a6f8147c81f5aaec4111b34385c04697) | framework / component | — | MIT | [v0.14.0](https://github.com/tinygrad/tinygrad/releases/tag/v0.14.0) | Tensor framework with CPU/Metal/CUDA backends, not a validated standalone LLM server. Model runner/format/allocator proof and exact platform requirements unknown. |
| [Candle](https://github.com/huggingface/candle/tree/e3e84bdddd7166561f862054a54a82fa49bde1b8) | framework / component | — | MIT OR Apache-2.0 | Unresolved | Rust framework and runnable examples, not one standalone server API; independent adapter must specify exact example/model/kernel. Dual MIT/Apache license files verified. |
| [ONNX Runtime GenAI](https://github.com/microsoft/onnxruntime-genai/tree/d779f61e5d2b6a0bc40102faaf0d86de53899a9d) | engine / native | — | MIT | [v0.20.0](https://github.com/microsoft/onnxruntime-genai/releases/tag/v0.20.0) | Different ONNX artifact/EP stack. CUDA and cuDNN ABI, exact CPU-ISA and SM75 coverage not confirmed for current wheel; generic EP may partition to CPU. Must prove no prohibited fallback. |
| [ExecuTorch](https://github.com/pytorch/executorch/tree/06870ff73d99bb403ee3cdc1480a2afbc2e369e6) | framework / component | — | BSD-3-Clause (project license) | [v1.6.0](https://github.com/pytorch/executorch/releases/tag/v1.6.0) | PyTorch export/delegate deployment framework; .pte target specialized, backend operator coverage required. CPU fallback is possible. Experimental server is not a validated Badgr adapter or generic engine runner. |
| [LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM/tree/fc17a81321127fa4c75e377980af1991c6f475a2) | engine / native | — | Apache-2.0 | [v0.21.0](https://github.com/google-ai-edge/LiteRT-LM/releases/tag/v0.21.0) | Edge LLM runtime with model-specific bundles and platform support; Raspberry Pi and Windows ARM64 mentioned. Exact GPU/NPU driver, delegate operator coverage and guard proof required before claims. |
| [WebLLM](https://github.com/mlc-ai/web-llm/tree/1cb0d599d09b13b9af53cb2c5b30b26f83405773) | wrapper / derived | mlc-llm | Apache-2.0 | [v0.2.89](https://github.com/mlc-ai/web-llm/releases/tag/v0.2.89) | WebGPU/WASM deployment stack on MLC, browser device and quota capability dependent. Browser resource isolation and shutdown differ; don't pool with native benchmarks. |
| [FlashInfer](https://github.com/flashinfer-ai/flashinfer/tree/7a651a1fefde573bf38eaef273a73d1f09815ef4) | kernel-library / component | — | Apache-2.0 | [v0.7.8](https://github.com/flashinfer-ai/flashinfer/releases/tag/v0.7.8) | Kernel library, not a complete server. SM75+ supported broadly, actual individual kernels narrower. Installed kernel/driver/host model must be checked; no standalone ranking. |
| [LMCache](https://github.com/LMCache/LMCache/tree/04f6f001c16428108db2de019562a505cfa61904) | storage-plugin / component | — | Apache-2.0 | [v0.5.9](https://github.com/LMCache/LMCache/releases/tag/v0.5.9) | KV cache extension with CPU/disk/remote tiers. Do not benchmark as distinct engine; enforce verified quotas, local-only policy, cold/warm cache protocol and server security. |
| [LFM3 Metal](https://github.com/Liquid4All/lfm3-metal/tree/18ba8fc8eec73050854254702af37084de235d28) | engine / native | — | Unknown | Unresolved | Model-specific Metal4 batch-1 engine for LFM3-1.7B and VL-2B with paired DFlash2 draft. Requires Apple10+ neural accelerators (M5/M6/A19/A20), not M2. License not located: source viewing alone does not authorize use/redistribution. |
| [MLX-DSpark](https://github.com/ARahim3/mlx-dspark/tree/70dd0763b7e69fe18f7232578f5e1a0a0f940a62) | wrapper / derived | mlx, mlx-vlm | MIT | [v0.21.4](https://github.com/ARahim3/mlx-dspark/releases/tag/v0.21.4) | MLX speculative plugin/runner with paired draft and target; exact model-family compatibility required. Do not remove quarantine or weaken security to install unsigned app; no automatic installation. |
| [CTranslate2](https://github.com/OpenNMT/CTranslate2/tree/968caf27170109308fc1522627a1b1d9c630ae2e) | engine / native | — | MIT | [v4.9.5](https://github.com/OpenNMT/CTranslate2/releases/tag/v4.9.5) | Independent C++ generator supports listed decoder models after conversion. Official x86 prebuilt AVX/AVX2/AVX512 dispatch, CUDA CC>=3.5; exact wheel ABI/sm75/INT8 eligibility and GPU proof still required. Experimental Apple MPS is a separate explicit backend. |
| [Muse Inference](https://github.com/meta-models/muse-inference/tree/2593f4f4ffe11e0786decd688aa620b3f4abf5c8) | wrapper / derived | executorch | Apache-2.0 | Unresolved | Muse-family launcher/server backed by ExecuTorch and native kernels. macOS26.2+ Apple, Linux x64 glibc2.34+/CUDA13.2 or ROCm10.0; Pinned Glimmer 1.5 INT4 CUDA text and vision SM80+, NVFP4 SM120 only. Named protocol-only probe; no managed execution. Large 30B model fit not established; avoid counting as separate lineage. |

The generic OpenAI-compatible endpoint entry is transport only and has no
upstream artifact or engine capability claim.

## Capability-driven prioritization (not launch authorization)

A source can positively declare a GPU architecture but leave host CPU ISA,
binary ABI, model architecture, model format, runtime version, memory margin,
tool calling and native token accounting unknown. Resolve these separately.
Never install a runtime or run an upstream shell snippet merely because it
appears in documentation.

For example, on a Linux x64 machine with **AVX but not AVX2/FMA**, NVIDIA
**Turing SM75**, 8 GiB dedicated GPU and approximately 8 GiB system RAM:

1. Baseline llama.cpp: already supports the Badgr owned strict native lifecycle.
   Check the actual compiled ISA/backend and all existing resource guards.
2. **CTranslate2** is the strongest independent investigation lead from this
   snapshot. Its [pinned hardware support document](https://github.com/OpenNMT/CTranslate2/blob/968caf27170109308fc1522627a1b1d9c630ae2e/docs/hardware_support.md)
   explicitly documents x64 prebuilt AVX/AVX2/AVX512 dispatch and NVIDIA CUDA
   compute capability 3.5 or newer. Its current docs describe INT8 support on
   compatible GPUs. A CTranslate2-specific small supported model conversion,
   wheel CPU-ISA/CUDA driver/library compatibility, exact GPU provider
   residency and accuracy/token-accounting adapter must still be verified
   before any admitted benchmark. A GPU minimum alone cannot prove host
   compatibility.
3. **ExLlamaV3** explicitly declares CUDA Turing SM75+, but PyTorch build
   dependencies must support this AVX-only CPU. EXL3 is a separate model format.
   It is promising, not yet an eligible launch.
4. **ONNX Runtime GenAI** has documented CUDA support, but generic execution
   providers can allocate unsupported operations to the CPU. No positive exact
   wheel SM75 plus AVX-only host proof was located; profile is exploratory.
5. ik_llama.cpp is a derivative, and its pinned README explicitly states
   supported CPU AVX2+ / ARM NEON, CUDA Turing+, while AVX-only support is not
   maintained; do not infer that GPU-only execution makes its host code safe.
   vLLM's current GPU docs list CC7.5+, not AVX1/PyTorch compatibility.
6. Current mistral.rs official CUDA prebuilts explicitly **exclude Turing**;
   do not assume a custom source build supports it. DeepInfer documents SM100
   or Ascend 950, not RTX Turing. KTransformers' supported CPU kernels require
   AVX2 or better. FlashInfer is a kernel library; it is not a third engine.

For an Apple Silicon **M2 / 16 GiB unified memory** example:

1. llama.cpp Metal baseline.
2. MLX-LM (native MLX family) is an independent engine family with a compatible
   platform declaration. Use exact converted model artifacts, memory pressure,
   swap/pageout and teardown evidence; package names alone are not readiness.
3. mistral.rs official arm64 Metal prebuilt/SDK path is a viable independent
   third research candidate; its dynamic paged KV pool must be bounded and
   independently guarded, and exact model formats and installed version verified.
4. oMLX, vLLM-MLX and EXO use MLX-based compute, not additional independent
   native lineages. They are interesting separate serving/distributed profiles.
   MLX-VLM is a separate multimodal stack and must not pool with text-only tasks.
5. Splash declares Apple M3+ and macOS 26.4+. Liquid4All lfm3-metal specifically
   requires **MTLGPUFamilyApple10 or newer** (M5/M6 or A19/A20 neural
   accelerators), not merely a Metal 4 API. M2 does not meet either declared
   minimum. Its license was not established at the reviewed pin.
6. Sushi's current native Cooler engine is explicitly zero-MLX, and a
   specialized STQ model pack is not directly interchangeable with GGUF.
   The documented 16 GiB example streams weights and recommends raising GPU
   limits, outside an existing 8 GiB policy; no system setting should be changed.
7. Muse Inference requires macOS26.2+ Apple Silicon, or Linux x64 with
   CUDA13.2/ROCm10, and is an ExecuTorch-based Muse launcher with custom kernels.
   Its large 30B artifacts and optional variant constraints must pass the actual
   memory guard; availability does not imply they fit. The pinned
   [models.yaml](https://github.com/meta-models/muse-inference/blob/2593f4f4ffe11e0786decd688aa620b3f4abf5c8/models.yaml)
   declares Glimmer 1.5 CUDA INT4 text and vision minimum SM80 and NVFP4
   requires SM120. These declarations exclude SM75 for those specific CUDA
   variants, not every future engine release or other backend. The pinned
   [README](https://github.com/meta-models/muse-inference/blob/2593f4f4ffe11e0786decd688aa620b3f4abf5c8/README.md)
   documents `GET /v1/models`, and the
   [LICENSE](https://github.com/meta-models/muse-inference/blob/2593f4f4ffe11e0786decd688aa620b3f4abf5c8/LICENSE)
   identifies the project as Apache-2.0. The named adapter is metadata-only,
   not proof of installed Muse, ExecuTorch, weights or model fit. The
   [pinned CLI](https://github.com/meta-models/muse-inference/blob/2593f4f4ffe11e0786decd688aa620b3f4abf5c8/python/src/muse_inference/cli.py)
   imports the Python distribution; a launcher hash alone cannot establish
   that closure, so Badgr does not execute its version/help command.

For newer Apple neural-accelerator hardware and larger unified memory,
lfm3-metal, Splash, Sushi and larger-capacity MLX serving are research leads,
not retroactive support on earlier hardware. AMD Strix Halo-specific Halogen
requires review of its EULA and exact device/backend. Colibri's streaming and
KTransformers' offload are not permission to bypass a full discrete-GPU
residency policy. Browser, NPU, heterogeneous and multi-device modes need
distinct native receipts and resource policy scopes.

## Integration and recurring discovery

Use the reviewed seed as a bounded starting catalog, then discover new releases
or new projects through official GitHub APIs/topics, model publisher repositories,
official release/blog documentation and papers. Treat community mentions as
leads only. Verify ownership, source repository/default branch, exact revision
and versioned license, hardware lanes and model format, distribution integrity
and dependency constraints. Record upstream evidence date separately from
local install identity and benchmark dates.

A safe ranking can prioritize (not authorize) projects with documented
hardware/format fit, reproducible build artifacts, maintenance/release evidence,
security/known-risk review, distinctive measured workload targets and
independent runtime lineage. Missing evidence lowers confidence rather than
becoming a fabricated zero performance score. Do not rank by popularity alone.

Suggested transition states are discovered → documented → explicitly authorized
isolated acquisition → installed identity verified → supported managed
adapter validated → exact candidate admitted → guarded measurement archived.
Any uncertain source, artifact, license, storage, memory, device/host ISA,
process ownership, sandbox or cleanup proof must fail closed. No commands,
flags, executable paths, network destinations, resource limit changes or
installation authority come from this seed. Test source adapters with synthetic
fixtures before any hardware trial, and require approved exact runtime
provenance and existing watchdog proof for real public results.

## Metadata discovery collector (one bounded cycle)

`packages/badgr-local/src/enhanced/engine-discovery.js` exports the following
source-only integration hooks:

- `normalizeEngineDiscoveryOptions(options)` validates opt-in, interval,
  request and duration bounds, GitHub topic slugs, optional HF and arXiv terms,
  selected official public feed URLs, and user-supplied community leads.
- `collectEngineDiscovery({seed, prior, hardware, options, fetchImpl, now, signal})`
  returns one sanitized schema-v1 discovery cycle. It is disabled unless
  `options.enabled === true`. It does not spawn a daemon or background loop.
  Default cadence is 1440 minutes; interval is bounded to 15–10080 minutes.
  It checks due time unless explicitly forced, and never bypasses an origin's
  persisted rate-limit cooldown even when forced.
- `engineDiscoveryDue(state, now)` is the cadence check for the existing
  scheduler. A caller must hold its existing scheduling/cache ownership lock
  around read → collect → persist; do not run another independent loop.
- `readEngineDiscoveryCache(home)` and `writeEngineDiscoveryCache(home, state)`
  use a selected owned absolute app-home directory, a 3 MiB maximum regular
  private cache file, no final symlinks, atomic temp write/rename, and validated
  typed metadata. Existing corrupt/unsafe cache files are not overwritten.

The default opted-in cycle has three fixed GitHub topic searches, six rotating
known-engine latest-release lookups, up to three exact commit resolutions for
new leads, a maximum of 16 total requests and 120 seconds overall. Hard maximum
limits are 24 requests, 180 seconds, 15 seconds per request and 1 MiB per response.
Release lookups rotate by oldest attempted check so 404/rate-limit/transient
failure cannot starve later entries. Latest stable release 404 can establish an
empty checked listing when no prior data exists; it is not a deprecation claim,
and an earlier verified release is preserved if it later returns 404. Incomplete
search responses and network failures retain the earlier successful snapshot.
ETag 304 revalidates without replacing prior observation timestamps.
Unknown, stale, partial, aborted and offline observations remain visible with
their actual observed/checked time, not a fabricated new measurement.

Optional Hugging Face **public model/Space metadata** and arXiv paper results
are discovery leads, not newly verified executable projects. Optional JSON
Feed, RSS and Atom feeds must be selected from code-owned HTTPS public official
origins, without credentials/query parameters. No arbitrary URL from a repository
description, feed or paper is fetched. Redirects, unknown origins, oversized
payloads, XML DTD/entity declarations, private/internal repository metadata,
incomplete metadata and malformed cache entries are rejected. No API key or token
is read from the environment or cache, and fetch credentials are omitted. Raw
repository descriptions, diffs, code, model weights, shell instructions and HTTP
error bodies are not archived. User-supplied community links are accepted as
unverified leads only and are not fetched by this collector.

The score is a bounded, inspectable discovery priority, not a benchmark score.
It combines broad documented platform/backend *overlap* (not compatibility),
declared innovation evidence/topics, observed license class, exact version
reproducibility, recent maintenance and independent engine-lineage evidence.
Actual compatibility and security review remain explicitly unverified. Stars
are not used. Known seed entries are not overwritten. Exact newly resolved
GitHub release tag → commit and branch-head commit identities are retained in a
bounded distinct version history; an upstream tag change does not erase prior
pinned versions. A tag alone is not an exact source pin. No data record
can grant installation, model acquisition, launch, benchmark or cleanup
authority. This module adds no execution adapter, no public benchmark
result and no automatic external request to default local inventory or UI.
