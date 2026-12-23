# Contribute a public Badgr benchmark

This registry accepts **small, reviewable JSON benchmark summaries through pull requests**. It does not accept private exports, source conversation history, API keys, model files, prompts, raw tool traces, log files, hostnames, IPs, local paths, user or contributor identifiers, or proprietary data. GitHub itself normally records the PR author's account; the leaderboard never collects/displays it as a benchmark field.

## Export privately, convert locally, and review

Use a completed owned scheduled Badgr run where independent memory watchdog telemetry confirms the full lifecycle, including successful cleanup. CUDA requires strict full GPU residency. Never publish a failed/aborted run as a completed result. A measured failed *task* within a complete agent benchmark counts against accuracy; it is not removed.

1. Export the private archive outside your repository:

   ```sh
   badgr enhance export --format json --file /path/to/private-badgr-export.json
   ```

   Choose the appropriate private Badgr home if needed. **Do not copy the export to this repository.**

2. Find the private ID of the completed `scheduled-result` plan record in your archive. Resolve the exact public model repository, immutable source revision and quantization; independently compare the model's SHA256 or publisher artifact checksum. Use the SHA of the Badgr source that actually ran the benchmark, not the latest commit if the runner was older.

3. From a local checkout:

   ```sh
   node public-leaderboard/convert.mjs \
     --input /path/to/private-badgr-export.json \
     --run-id YOUR_PRIVATE_LIFECYCLE_RECORD_ID \
     --model-repo PUBLIC_ORG/PUBLIC_MODEL \
     --revision IMMUTABLE_PUBLIC_MODEL_REVISION \
     --quantization Q4_K_M \
     --badgr-commit EXACT_BENCHMARK_SOURCE_COMMIT \
     --output /path/to/private-review-directory
   ```

   The converter performs a strict allowlist reduction, checks linked artifact/run/guard identities and aggregate agent outcomes against matched trials, checks memory scope and counters, and writes a canonical digest-named JSON summary. No network calls, Git writes or publishing occur. It intentionally refuses old unguarded runs or missing evidence. Model repository/revision are explicitly operator-declared public metadata. Match the publisher checksum yourself.

4. Inspect the entire review file before submitting. Ensure it identifies only public model and hardware specifications and the intended numeric measurements. Do not add a username, free-form description, timestamps, paths, source private record IDs, raw results, or notes. Avoid revealing machine-specific hardware details if sensitive.

5. Copy only the generated `<contributionId>.json` to `public-leaderboard/contributions/`. The checksum is the SHA256 of **canonical public summary content** (without its contribution ID), not a private archive hash. Files use two-space JSON indentation and one trailing newline. Any substantive correction produces a replacement digest/filename; remove the superseded contribution in the same PR rather than submitting two observations as independent.

6. Run validation and build:

   ```sh
   node --test public-leaderboard/tests/*.test.mjs
   node public-leaderboard/build.mjs
   ```

   Open a pull request with only the reviewed summary. Existing contributions should not be edited without an evidence-backed correction. Automated validation checks schema, checksums and basic internal consistency; it does not independently reproduce or guarantee community measurements. Do not claim a benchmark as verified by the project solely because CI passes.

## What is shown

- Model public repository, immutable revision, quantization and weight artifact SHA256.
- Public GPU/Apple unified machine/CPU model, device memory, system RAM, operating system, architecture. Device labels use recognized hardware-vendor formats, not hostnames.
- Native backend/build, context, cache, flash attention, batch/microbatch, threading and optimization class (no runtime paths). Unspecified settings remain null.
- Dedicated CUDA process VRAM, macOS physical-footprint ledger, or Linux process RSS high water; these are different measurement scopes. Ceiling, reserves, sampled minimum available memory and sample count are included. No raw telemetry.
- Inference protocol throughput and time-to-first-token. Informational performance smoke results are shown but cannot be ranked alongside the matched full-generation protocol.
- Complete agent workload strict/functional counts, denominator, summed elapsed time and derived correct tasks per minute. Task failures and timeouts remain in measured denominator; infrastructure failures are not silently excluded from completed claims.

Protocol SHA256 includes exact Badgr source commit, suite and case-set hash, version, context, seed, token budget, timeouts, repetitions, warmups and framework settings. Quality or speed ranking is enabled only with a single matched protocol selected. Cross-hardware comparison then uses identical workload settings while retaining model/runtime/optimization differences.

## Fictional example and Pages

`examples/fictional.json` and `tests/fixture.mjs` contain **entirely fictional illustrative measurements**. They are explicitly excluded from the published build. Never copy them into contributions.

The static site builds into `public-leaderboard/dist/`, using only the approved static files and contributions. No cloud API, tracking, public database, model downloads or paid service is needed. GitHub Pages should use **GitHub Actions** as its deployment source. The workflow validates PRs without deployment permissions; a validated push to main or manual main dispatch publishes a Pages artifact. The repository owner must enable Pages and confirm the actual deployment URL.

All source remains Apache-2.0.
