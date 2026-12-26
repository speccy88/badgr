# ModelScout

**A local AI benchmarking workbench for making informed model and hardware decisions.**

ModelScout (formerly Badgr Lab) is an independent, Apache-2.0 fork of [AiBadgr/badgr](https://github.com/AiBadgr/badgr). It extends the original Badgr Local inference server and benchmark with an opt-in, reproducible benchmark runner: discover models for your hardware, select or automatically test unseen compatible variants, archive measurements, and explore hypothetical hardware before purchasing or upgrading.

The repository and Pages now use the ModelScout name. Existing `badgr` commands, package names, configuration, private archives and benchmark/protocol identities remain compatible; no historical evidence is renamed.

It is for local-model enthusiasts, developers, and researchers who want to know not just how quickly a model generates tokens, but how reliably it completes a useful task on their own hardware.

## At a glance

| Area | Capability |
|---|---|
| Discover | Local model directories, Ollama manifests and optional bounded Hugging Face metadata discovery |
| Engines | Evidence-first project catalog, read-only installation hints, explicit pinned metadata probes and bounded research preview; native support is measured separately |
| Evaluate fit | Architecture-aware weights, KV cache and runtime-overhead estimates; context ladders |
| Measure | Local OpenAI-compatible and Ollama endpoints, managed llama.cpp, native llama-bench and MLX measurements |
| Optimize | Bounded measured tuning with held-out validation |
| Evaluate agents | Versioned synthetic tasks, strict artifact checks, reference agent and optional Pi/Nanobot adapters |
| Compare | Interactive sortable matrix of measured benchmark results; matched task rankings, latency, throughput, confidence intervals and Pareto frontiers |
| Explore hardware | Editable hypothetical RAM, GPU/VRAM, context, quantization and CAD cost assumptions |
| Preserve evidence | Private SQLite history, local dashboard, JSON/CSV/HTML/Markdown/SVG exports and chart PNG |
| Automate | Adjustable discovery cadence, automatic or manual selection, exact-identity deduplication, verified downloads, retention policies, and archived results |
| Use anywhere | Responsive web UI, interactive terminal UI for SSH/headless machines, and scriptable CLI for cron and agents |

See the [engine platform guide](docs/enhanced/engine-platform.md) for the new inference engine inventory, capability evidence, and guarded-workflow boundaries.

See the [implementation and measurement status](docs/enhanced/IMPLEMENTATION-STATUS.md) for which protocols are implemented, which have actual published measurements, and what remains gated or unavailable.

## Design philosophy

- **Local-first, not cloud-dependent.** Benchmarking does not require an account, an external GPU service or a hosted fallback. The enhanced dashboard binds to loopback.
- **Evidence over marketing.** Generation speed, prompt processing, first-response latency, task success and memory mean different things. Unknown values stay unavailable; simulated values are never presented as measurements.
- **Fair comparison.** Rank only comparable task sets and settings. Preserve runtime, model, hardware, test version and workload identity. A fast model is not necessarily the best coding or agent model.
- **Hardware-neutral.** Detect the machine where the program runs. User-defined profiles are hypothetical, not hard-coded machine benchmarks.
- **Explicit resource ownership.** Unattended downloads and retention are opt-in. Only models downloaded and owned by ModelScout may be removed; existing files and benchmark evidence are preserved. An OS schedule is created by the operator, not installed silently.
- **Keep the original spirit.** The dark navy/cyan interface carries forward the upstream benchmark's visual language. The existing Badgr Local control panel, legacy benchmark and functional interfaces remain available without promotional sign-up cards.

## Screenshots and interactive demonstration

The screenshots for this guide use an isolated **fictional demonstration dataset**, not measured performance or real hardware. Run the same demo to explore the dashboard without downloading a model or making an API request:

```bash
node packages/badgr-local/examples/enhanced/demo.mjs
```

Open the printed loopback URL (port 8766 by default). Overview shows recorded hardware and throughput; Comparisons shows the illustrative runs and matched workload charts; Hardware simulator lets you change capacities and assumptions. Automation actions and exports are disabled in demo mode. Press Ctrl+C to stop and clean up its temporary store.

### Overview

![Badgr Lab dashboard with a fictional hardware profile and example throughput](docs/enhanced/screenshots/overview.png)

### Automated discovery and benchmark preferences

![Read-only automation controls and fictional compatibility candidates](docs/enhanced/screenshots/automation.png)

### Terminal interface

![Interactive terminal interface in the matching Badgr palette](docs/enhanced/screenshots/terminal.png)

![Terminal candidate selection and compatibility](docs/enhanced/screenshots/terminal-candidates.png)

![Terminal benchmark comparison matrix with fictional data](docs/enhanced/screenshots/terminal-matrix.png)

Try the same fictional terminal demonstration in an interactive terminal with `node packages/badgr-local/examples/enhanced/terminal-demo.mjs`. It does not read your private results or launch models.

### Interactive benchmark matrix

![Sortable benchmark matrix with distinct matched test groups](docs/enhanced/screenshots/matrix.png)

### Matched workload comparisons

![Illustrative comparison chart showing strict success and correct tasks per minute](docs/enhanced/screenshots/comparisons.png)

### Hardware simulator

![Hypothetical memory fit and user-supplied CAD cost assumptions for two generic hardware profiles](docs/enhanced/screenshots/simulator.png)

### Mobile layout

<img src="docs/enhanced/screenshots/mobile.png" alt="Responsive Badgr Lab overview on a narrow viewport, using fictional data" width="360">

These are actual pre-rename captures (they retain the former Badgr Lab branding) of the running browser and terminal interfaces in isolated demonstration mode. All models, metrics, hardware and prices in the screenshots are fictional or explicitly hypothetical; the demo's records cannot enter normal rankings or be exported as benchmark results.

## Quick start

### 1. Install the checkout

Install Git and Node.js **24 recommended** (22.13 or newer is required for enhanced SQLite). Run:

```bash
git clone https://github.com/speccy88/modelscout.git
cd modelscout
npm ci --ignore-scripts
node packages/badgr-local/bin/badgr-local.js enhance --help
```

This installs the JavaScript dependencies, not model weights, GPU drivers or an inference runtime. The enhanced CLI is invoked through the checkout entry point in this tutorial. If you package the fork's CLI, `badgr enhance` is its short form. Do not install the upstream npm CLI expecting this fork's enhanced commands.

Install the inference runtime for the hardware you will use. Automatic runs manage their own llama-server process; advanced adapters also support already-running Ollama and OpenAI-compatible endpoints and native MLX measurements.

### 2. Choose your interface (no JSON configuration)

From the checkout, launch either interface:

```bash
# Browser dashboard, local machine
node packages/badgr-local/bin/badgr-local.js enhance dashboard

# Interactive terminal interface, including SSH sessions
node packages/badgr-local/bin/badgr-local.js enhance tui
```

The web dashboard prints a private loopback URL, normally http://127.0.0.1:8765. Open **Automation**. In the terminal UI, choose the corresponding automation section. Both interfaces use the same private preferences and benchmark archive. On a remote machine, keep the dashboard local and optionally forward its port through an authenticated SSH session; no public listener is required.

1. Install an appropriate local inference runtime (automatic execution currently supports an installed **llama-server** for CPU, CUDA or Metal). Choose inference-only speed tests on machines without an agent sandbox, or prepare a local isolated agent sandbox for quality evaluation; see [installation](docs/enhanced/INSTALLATION.md).
2. Select **Discover compatible models**. Badgr detects the current hardware and scans common model locations and, if enabled, public Hugging Face GGUF metadata.
3. Choose a particular compatible candidate to test, or select automatic mode to let Badgr prioritize new compatible candidates from recent and popular catalogs using a capacity/precision screening heuristic. This is not a measured model quality prediction. The download toggle explicitly permits bounded downloads of verified immutable artifacts.
4. Set the discovery interval, model and download size limits, runtime, and retention policy. Choose **Safe fit** for conservative memory margins or **Absolute best / maximum capacity** for a more aggressive, physically bounded fit; the latter still requires actual successful load. The default cadence is 24 hours. Select **Run now**, **Test selected model**, or **Start session scheduling** to run whenever due while the dashboard is open. Already completed benchmark identities are skipped, including previously downloaded weights that Badgr has since removed.
5. Inspect the archived run report, including blocked or skipped models. Benchmarks and their evidence remain in the archive even if Badgr removes a model's downloaded weights. **Keep best** ranks comparable agent tests by strict accuracy, then correct tasks/minute, or inference-only tests by observed generation speed. It never ranks different hardware or protocols as though identical.

### 3. Run unattended from cron or an agent

You can configure and query automation from the CLI without creating JSON files:

```bash
node packages/badgr-local/bin/badgr-local.js enhance automation-config --enabled true --mode automatic --interval-hours 24 --retention keep-best --allow-downloads true
node packages/badgr-local/bin/badgr-local.js enhance automation-discover
node packages/badgr-local/bin/badgr-local.js enhance automation-run --dry-run
node packages/badgr-local/bin/badgr-local.js enhance automation-run
node packages/badgr-local/bin/badgr-local.js enhance automation-status
node packages/badgr-local/bin/badgr-local.js enhance automation-summary
# Alternatively, keep a foreground runner active; Ctrl+C stops it.
node packages/badgr-local/bin/badgr-local.js enhance automation-watch
```

Set a separate inference memory ceiling using the UI or `enhance automation-config --max-memory-gib 8`. The guarded owned runner preserves system headroom; for discrete NVIDIA cards it requires full GPU placement. Optional disk-backed lookup caches require explicit opt-in, their own size budget and verified engine support. This is not permission to fall back to CPU RAM or OS swap. Read [memory and SSD safeguards](docs/enhanced/AUTOMATION.md#memory-ceilings-and-disk-assisted-optimization) before enabling them.

To select an individual candidate from discovery, use `automation-run --model EXACT_CATALOG_ID`. A forced cycle bypasses the time window, not duplicate detection. Select agent quality (requires an isolated sandbox) or inference-only speed with `--benchmark-mode inference`; scores and retention rankings are scoped separately. The CLI emits structured result summaries for agents, including status, archived measurements and any blockers; an agent can run a cycle and return those verified results rather than inventing scores. A cron job can invoke the run command hourly, and the saved cadence controls whether new discovery and tests are due. Choose an appropriate absolute executable/check-out path and keep logs private:

```cron
0 * * * * cd /absolute/path/to/badgr && /absolute/path/to/node packages/badgr-local/bin/badgr-local.js enhance automation-run >> /private/path/badgr-automation.log 2>&1
```

An existing runtime, approved resource limits and available disk/RAM/accelerator headroom are required. Badgr never installs drivers or changes your system scheduler automatically. If a model cannot run safely or a source fails, the archive records the reason rather than treating it as a benchmark score.

### 4. Compare hardware and model fit

Open **Compatibility ladder**, select your saved hardware and catalog, choose the runtime and context length, then calculate. Inspect the breakdown of model weights, KV cache and overhead. Before upgrading hardware, open **Hardware simulator**, choose the same model catalog, edit two generic profiles and compare memory placement. Optionally enter your own hardware purchase price, system power, generation rate, annual hours and CAD electricity tariff. This is an estimate, not a recommendation to buy hardware.

### 5. Evaluate agent quality

Automatic runs use a versioned quick benchmark when an isolated local sandbox is available. Executable tasks use a verified rootless Podman environment; the evaluator never falls back to unrestricted host execution. The reference agent, Pi and optional Nanobot adapters remain available for advanced comparisons.

In **Benchmark matrix**, review results side by side, search and sort metrics within each matched group; use **Comparisons** for matched charts and workload rankings. Strict successful tasks/minute measures useful throughput, not raw token speed. Review [agent benchmark design](docs/enhanced/AGENT_BENCHMARKS.md), [scoring](docs/enhanced/SCORING.md) and framework installation instructions. For advanced, explicitly configured custom endpoints and native protocols see [backend configuration](docs/enhanced/BACKENDS.md). These low-level pathways are optional, not required for the normal automation workflow.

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

Prefix these commands with `node packages/badgr-local/bin/badgr-local.js enhance`. Read the [automation guide](docs/enhanced/AUTOMATION.md) and [scheduler and worker guide](docs/enhanced/WORKERS-SCHEDULER.md) before enabling actual downloads or runs. The project does not install OS schedules or dispatch arbitrary remote shell jobs.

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

## Community benchmark leaderboard

The community benchmark registry lists measured hardware profiles and reviewed benchmark summaries across models, quantizations, runtime builds and matched workload protocols. Contribute a sanitized JSON summary by pull request using the [contribution guide](public-leaderboard/CONTRIBUTING.md). Explore the live [ModelScout Community Benchmark Leaderboard](https://speccy88.github.io/modelscout/). The GitHub Pages Actions workflow validates and publishes contributions merged into `main`.
