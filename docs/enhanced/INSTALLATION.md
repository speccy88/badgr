# Installation and entry points

Requirements: Git, Node 24 (Node 22.13+ minimum for the standard-library SQLite database), npm. macOS, Linux and Windows share the same JavaScript code. Hardware-specific binaries and isolation support differ.

```bash
git clone https://github.com/speccy88/modelscout.git
cd modelscout
npm ci --ignore-scripts
npm run test:enhanced
node packages/badgr-local/bin/badgr-local.js enhance --help
```

ModelScout remains Apache-2.0. The existing `badgr` executable, package names and private storage paths are retained for compatibility. Nothing installs a service or downloads model weights automatically; explicit download-model is a bounded operator action. The normal Badgr entrypoint may auto-start its own model, so use the explicit `enhance` subcommand for benchmarking without replacing an existing service. Once Badgr CLI is built/bundled, `badgr enhance` is equivalent to the checkout command.

Choose the installed inference runtime separately:
- Linux: matching llama.cpp binary for actual CPU instruction set and GPU driver, or a running local Ollama.
- macOS Apple Silicon: Metal-enabled llama.cpp and an installed MLX-LM environment; keep existing model paths local.
- Windows: installed CPU/CUDA/Vulkan binaries matching GPU and OS; reference agent executable sandbox is not asserted on Windows.
- Older CPUs may need a compatible compiled binary. An executable reporting version does not prove that a specific model fits.

Copy the example JSON files from `packages/badgr-local/examples/enhanced` to a private directory. Change `model`, `baseURL`, binary and model paths to the actual installed local model. Do not commit private configs.

```bash
node packages/badgr-local/bin/badgr-local.js enhance hardware
node packages/badgr-local/bin/badgr-local.js enhance discover --config PATH_TO_CONFIG.json
node packages/badgr-local/bin/badgr-local.js enhance probe --config PATH_TO_CONFIG.json
node packages/badgr-local/bin/badgr-local.js enhance perf --config PATH_TO_CONFIG.json
node packages/badgr-local/bin/badgr-local.js enhance dashboard
```

`--home` selects a private result directory. Loopback dashboard port defaults to 8765. Use an authenticated SSH tunnel from another machine rather than making the dashboard publicly available. The `import` and `export` commands support transferring compatible JSON snapshots offline; files must be trusted and reviewed.

Agent tests that execute code require rootless Podman with cgroup v2 and verified isolation. Preload a trusted Python image yourself. If the probe fails, do not bypass it; direct text cases may run but executable cases are explicitly disabled.

See [workers and scheduling](WORKERS-SCHEDULER.md). The CLI supports `sync-serve --config FILE` and `sync-push --config FILE` with worker secrets supplied through dedicated `BADGR_...` environment variables; do not store these actual values in configuration or results. Loopback is default, private non-loopback requires TLS certificate and key files and explicit opt-in. The coordinator is result-only. `scheduled-run --config FILE --dry-run` accepts a plan, profile, limits and checks the private schedule state; an explicitly enabled non-preview scheduled-run accepts approved local GGUF candidates, immutable SHA-256 checks and configurable resource limits. No permanent scheduler is installed.

For hypothetical hardware, context and CAD economics, see [hardware simulator](HARDWARE_SIMULATOR.md). The dashboard uses the original Badgr navy/cyan palette by default; light theme is optional. PNG export is a browser-side chart download.
