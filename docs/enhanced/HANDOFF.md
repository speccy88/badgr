# Handoff

Start with upstream audit and the implementation checklist. Run the commands in INSTALLATION and verify the tests before changes. The enhancement resides in packages/badgr-local/src/enhanced with public synthetic fixtures; both CLI entrypoints import it only on explicit command. The legacy route must remain untouched. Private SQLite and JSON files are separate from the repository.

Current dependencies: Node 22.13+ SQLite (recommend 24), npm workspace dependencies from lockfile, optional separately installed llama.cpp / Ollama / MLX-LM / rootless Podman. Models are never committed. A manually created trusted Python container image is needed for executable agent cases. Native MLX helper requires a compatible installed MLX-LM version and local weights.

Tests: verify root `npm run test:enhanced`. Unit protocol/lifecycle fixtures are not real LLM performance measurements. Real hardware reports should record artifact SHA, build SHA, settings, telemetry, scope and raw counters privately. Use the existing upstream benchmark independently to obtain a legacy comparison. If a baseline test fails, preserve the diagnostic rather than editing legacy behavior to make the new enhancement look successful.

Remaining limitations and next priorities are in ROADMAP. Major incomplete items include fully automated downloads and scheduling, remote multi-host coordinator testing and automated distributed job scheduling, comprehensive runtime acceleration support, measured bandwidth/energy/thermal tuning, full calibrated recommendations beyond the matched workload subset ranking, richer report exports beyond current browser-side SVG chart PNG, and exhaustive real-hardware validation. Do not treat these as implemented.
