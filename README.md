# Badgr Lab

**A local AI benchmarking workbench for making informed model and hardware decisions.**

Badgr Lab is an independent, Apache-2.0 fork of [AiBadgr/badgr](https://github.com/AiBadgr/badgr). It extends the original Badgr Local inference server and benchmark with an opt-in, reproducible lab: discover models, assess memory requirements, measure actual performance, compare matched workloads, and explore hypothetical hardware before purchasing or upgrading.

It is for local-model enthusiasts, developers, and researchers who want to know not just how quickly a model generates tokens, but how reliably it completes a useful task on their own hardware.

## At a glance

| Area | Capability |
|---|---|
| Discover | Local model directories, Ollama manifests and optional bounded Hugging Face metadata discovery |
| Evaluate fit | Architecture-aware weights, KV cache and runtime-overhead estimates; context ladders |
| Measure | Local OpenAI-compatible and Ollama endpoints, managed llama.cpp, native llama-bench and MLX measurements |
| Optimize | Bounded measured tuning with held-out validation |
| Evaluate agents | Versioned synthetic tasks, strict artifact checks, reference agent and optional Pi/Nanobot adapters |
| Compare | Matched task rankings, latency, throughput, confidence intervals and Pareto frontiers |
| Explore hardware | Editable hypothetical RAM, GPU/VRAM, context, quantization and CAD cost assumptions |
| Preserve evidence | Private SQLite history, local dashboard, JSON/CSV/HTML/Markdown/SVG exports and chart PNG |
| Automate carefully | Explicit guarded schedules, verified immutable downloads and authenticated result-only synchronization |

## Design philosophy

- **Local-first, not cloud-dependent.** Benchmarking does not require an account, an external GPU service or a hosted fallback. The enhanced dashboard binds to loopback.
- **Evidence over marketing.** Generation speed, prompt processing, first-response latency, task success and memory mean different things. Unknown values stay unavailable; simulated values are never presented as measurements.
- **Fair comparison.** Rank only comparable task sets and settings. Preserve runtime, model, hardware, test version and workload identity. A fast model is not necessarily the best coding or agent model.
- **Hardware-neutral.** Detect the machine where the program runs. User-defined profiles are hypothetical, not hard-coded machine benchmarks.
- **Explicit resource ownership.** Never unload someone else's model, install a permanent job, or download weights behind the operator's back.
- **Keep the original spirit.** The dark navy/cyan interface carries forward the upstream benchmark's visual language. The existing Badgr Local control panel, legacy benchmark and functional interfaces remain available without promotional sign-up cards.

## Screenshots and interactive demonstration

The screenshots for this guide use an isolated **fictional demonstration dataset**, not measured performance or real hardware. Run the same demo to explore the dashboard without downloading a model or making an API request:

```bash
node packages/badgr-local/examples/enhanced/demo.mjs
```

Open the printed loopback URL (port 8766 by default). Overview shows recorded hardware and throughput; Comparisons shows the illustrative runs and matched workload charts; Hardware simulator lets you change capacities and assumptions. Exports are disabled in demo mode. Press Ctrl+C to stop and clean up its temporary store.

### Overview

![Badgr Lab dashboard with a fictional hardware profile and example throughput](docs/enhanced/screenshots/overview.png)

### Matched workload comparisons

![Illustrative comparison chart showing strict success and correct tasks per minute](docs/enhanced/screenshots/comparisons.png)

### Hardware simulator

![Hypothetical memory fit and user-supplied CAD cost assumptions for two generic hardware profiles](docs/enhanced/screenshots/simulator.png)

### Mobile layout

<img src="docs/enhanced/screenshots/mobile.png" alt="Responsive Badgr Lab overview on a narrow viewport, using fictional data" width="360">

These are actual browser captures of the running application in its demo mode. All models, metrics, hardware and prices in the screenshots are fictional or explicitly hypothetical; the demo's records cannot enter normal rankings or be exported as benchmark results.

## Quick start

### 1. Install the checkout

Install Git and Node.js **24 recommended** (22.13 or newer is required for enhanced SQLite). Run:

```bash
git clone https://github.com/speccy88/badgr.git
cd badgr
npm ci --ignore-scripts
node packages/badgr-local/bin/badgr-local.js enhance --help
```

This installs the JavaScript dependencies, not model weights, GPU drivers or an inference runtime. The enhanced CLI is invoked through the checkout entry point in this tutorial. If you package the fork's CLI, `badgr enhance` is its short form. Do not install the upstream npm CLI expecting this fork's enhanced commands.

Choose an existing local runtime independently: llama.cpp for your CPU or supported accelerator, Ollama if installed, or MLX-LM on Apple Silicon. For a first functional benchmark start a model you already have using that runtime, then leave its HTTP endpoint running.

### 2. Detect your hardware and discover models

```bash
node packages/badgr-local/bin/badgr-local.js enhance hardware
node packages/badgr-local/bin/badgr-local.js enhance discover --config packages/badgr-local/examples/enhanced/discover.json
node packages/badgr-local/bin/badgr-local.js enhance dashboard
```

The supplied discovery example explicitly opts into a small Hugging Face metadata search; it **does not download weights**. To stay offline, copy the JSON file, set `huggingFace: false` and provide `localRoots` and/or `ollamaRoots` for installed files. The dashboard prints its URL (default http://127.0.0.1:8765).

### 3. Measure a running model

Copy [perf-endpoint.json](packages/badgr-local/examples/enhanced/perf-endpoint.json) to your own private directory and edit the runtime URL and model ID. Example shape:

```json
{
  "backend": {
    "kind": "openai",
    "baseURL": "http://127.0.0.1:8080",
    "model": "REPLACE-WITH-INSTALLED-ID"
  },
  "benchmark": {"repetitions": 3, "warmups": 1, "maxTokens": 128, "timeoutMs": 120000}
}
```

Probe it first, then benchmark it:

```bash
node packages/badgr-local/bin/badgr-local.js enhance probe --config my-perf.json
node packages/badgr-local/bin/badgr-local.js enhance perf --config my-perf.json
```

The endpoint must already exist and serve the selected model. Missing native token timings stay unknown. For native prompt/generation throughput, use `native-bench --config FILE` or `native-mlx --config FILE` with an installed binary/environment and already installed model; see [backend configuration](docs/enhanced/BACKENDS.md). Keep exact context, quantization and generation settings with every result.

### 4. Compare hardware and model fit

Open **Compatibility ladder**, select your saved hardware and catalog, choose the runtime and context length, then calculate. Inspect the breakdown of model weights, KV cache and overhead. Before upgrading hardware, open **Hardware simulator**, choose the same model catalog, edit two generic profiles and compare memory placement. Optionally enter your own hardware purchase price, system power, generation rate, annual hours and CAD electricity tariff. This is an estimate, not a recommendation to buy hardware.

### 5. Evaluate agent quality

Copy [agent.json](packages/badgr-local/examples/enhanced/agent.json), supply the local endpoint/model, and prepare a trusted Python container image using rootless Podman with cgroup v2. The evaluator validates the sandbox and disables executable trials rather than falling back to host execution.

```bash
node packages/badgr-local/bin/badgr-local.js enhance agent --config my-agent.json
node packages/badgr-local/bin/badgr-local.js enhance recommend
```

Start with the quick level before larger suites. Review [agent benchmark design](docs/enhanced/AGENT_BENCHMARKS.md), [scoring](docs/enhanced/SCORING.md) and framework installation instructions. In Comparisons, select the workload and rank matched runs. Strict successful tasks/minute measures useful throughput, not raw token speed. Pi and Nanobot are optional; their versioned dependencies and isolation requirements are documented.

### 6. Keep and share results

```bash
node packages/badgr-local/bin/badgr-local.js enhance history
node packages/badgr-local/bin/badgr-local.js enhance export --format json --file my-results.json
node packages/badgr-local/bin/badgr-local.js enhance export --format html --file my-report.html
```

Records live in `~/.badgr-local/enhanced` by default; `--home DIR` selects a separate private store. Exports never overwrite an existing file. Inspect exports for private machine names, paths and traces before sharing. The PNG chart download runs locally in your browser.

## Advanced workflows

| Command | Use |
|---|---|
| `estimate --config FILE` / `simulate --config FILE` | Memory/context ladder or hypothetical hardware comparison |
| `native-bench --config FILE` / `native-mlx --config FILE` | Native installed-runtime measurements |
| `tune --config FILE` | Bounded configuration trials and held-out verification |
| `download-model --config FILE --dry-run` | Inspect an explicit immutable GGUF download plan |
| `plan --config FILE --dry-run` | Review candidates without downloading |
| `scheduled-run --config FILE --dry-run` | Preview a guarded local workflow |
| `sync-serve --config FILE` / `sync-push --config FILE` | Authenticated result-only synchronization |
| `calibrate --config FILE` | Compare compatible footprint measurements and scope calibration |

Prefix these commands with `node packages/badgr-local/bin/badgr-local.js enhance`. Read the [scheduler and worker guide](docs/enhanced/WORKERS-SCHEDULER.md) before enabling actual downloads or runs. The project does not install OS schedules or dispatch arbitrary remote shell jobs.

## Architecture and current support

The enhanced modules are under `packages/badgr-local/src/enhanced/`, separated from the original local gateway and benchmark. The dashboard is a dependency-light local web interface. The store retains versioned evidence records; adapters own only services they launch. See the [architecture](docs/enhanced/ARCHITECTURE.md), [hardware support](docs/enhanced/HARDWARE_SUPPORT.md), [methodology](docs/enhanced/BENCHMARK_METHODOLOGY.md) and [validation](docs/enhanced/VALIDATION.md).

The enhanced workbench has been exercised on real CPU, CUDA, Metal and MLX inference backends, and on rootless Podman agent evaluation. The test suite also includes controlled fixtures that do not establish real hardware performance. Actual support is conditional on architecture, installed binaries, drivers, model format and feature availability. Windows, broader accelerator families, multi-GPU calibration and energy measurements need further real-machine coverage. Nanobot's native package integration has tests but a full live isolated model benchmark is not yet established. Hermes integration is future work. Historical suites include explicitly labeled adaptations and reconstructions; their results are not interchangeable with the original harnesses. Consult [handoff and limitations](docs/enhanced/HANDOFF.md) and the [implementation checklist](docs/enhanced/IMPLEMENTATION_CHECKLIST.md) for the exact remaining scope.

## Development and documentation

```bash
npm run test:enhanced
```

See [enhanced contributing guide](docs/enhanced/CONTRIBUTING.md), [security](docs/enhanced/SECURITY.md), [roadmap](docs/enhanced/ROADMAP.md) and [installation](docs/enhanced/INSTALLATION.md).

Original components remain in the repository: [Badgr Local](docs/badgr-local.md), [legacy CLI commands](docs/cli-commands.md), shared utilities, remote job action and clients. Existing explicitly configured remote service endpoints continue to function where credentials and upstream support permit. They are not required by the enhanced lab.

## License and attribution

Apache-2.0; see [LICENSE](LICENSE). This is an independent fork of the original [Badgr project](https://github.com/AiBadgr/badgr). Original source history and licensing are preserved. The enhanced benchmarking workbench is a separate extension and is not an official release or endorsement from upstream maintainers.
