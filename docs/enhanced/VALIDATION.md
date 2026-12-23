# Validation evidence and scope

The enhancement tests use deterministic fixtures and actual loopback HTTP subprocess lifecycle/SQLite tests. They do not pretend the fixtures are LLM intelligence measurements.

- Selected legacy Badgr benchmark, discovery, HF variants, machine, model support, models and llama.cpp test files: 130/130 passed in the cloud checkout.
- Full upstream test suite initiated before enhancement integration. Three pre-existing sandbox-dependent failures were observed (local-skills Python/JS execution; two task-check coding sandbox tests); the complete run did not finish within the available test window. Do not claim all legacy tests pass.
- Actual enhanced local CLI hardware inventory ran in Linux cloud. A bounded live Hugging Face search and tree query returned 20 quantization variants and no errors; partial catalog coverage was explicitly indicated due configured page/repository caps. No weight files downloaded. Actual metadata range probe was tested separately; not a physical runtime compatibility benchmark.
- Enhanced tests include private SQLite lifecycle, collision rejection, workflow and CLI, deterministic metrics, authenticated result-only loopback sync and replay rejection, scheduling dry-run and cooperative interruption, local backend stream and lifecycle, architecture/quantization metadata and memory estimation, fail-closed reference sandbox and independent scoring. Optional Pi package tests run when its exact dependency directory is present.
- Physical Mac/PC benchmark measurements and private trace results are intentionally not stored in this public repository. Hardware support claims require actual evidence in the user's private report; unsupported and untested features remain in the roadmap.
