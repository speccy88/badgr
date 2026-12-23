# Agent benchmark suites

See [fixture notes](../../packages/badgr-local/src/enhanced/fixtures/README.md) and [methodology](BENCHMARK_METHODOLOGY.md). The built-in reference agent is a reproducible tool loop. It uses local chat completions and tool results, with independent validators. It does not grant an LLM the user's filesystem, network or credentials. Executable trials use verified disposable rootless containers and explicitly bounded resources. Failed verification disables executable cases rather than running unrestricted host processes.

Historical fixture adaptations and new reconstructions are versioned distinctly. Historical scores belong to the historical harness, not the adapted reference agent. Synthetic redistributable fixtures are included; personal traces and original private materials are not.

Select a level in the local JSON config for `enhance agent`. The result includes individual trace events, retries, errors, counts, strict and functional completion, and throughput. A low score can reflect a protocol or agent framework mismatch; inspect individual failures and compare matched settings.

## Optional framework comparison

The native Pi core adapter uses its pinned official packages (install separately with `npm ci --prefix packages/badgr-local/frameworks/pi --ignore-scripts`). The harness substitutes its own local transport and sandbox-backed tools rather than using a general-purpose agent's host shell or files. Set `framework: "pi"` and `depsDir` to the absolute local optional dependency directory in the agent JSON. `framework-probe --config ...` checks availability without running a mission. The reference framework remains the default. Native Pi protocol orchestration tests use a scripted transport; actual model comparison requires the isolated real-machine run. Nanobot is explicitly reported unavailable until a native adapter is verified. Hermes native integration is planned.
