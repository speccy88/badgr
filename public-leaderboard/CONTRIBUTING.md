# Contribute a public ModelScout benchmark

This registry accepts **small, reviewable JSON benchmark summaries through pull requests**. It does not accept private exports, source conversation history, API keys, model files, prompts, raw tool traces, log files, hostnames, IPs, local paths, user or contributor identifiers, or proprietary data. GitHub itself normally records the PR author's account; the leaderboard never collects/displays it as a benchmark field.

## Export privately, convert locally, and review

Use a completed owned scheduled ModelScout run where independent memory watchdog telemetry confirms the full lifecycle, including successful cleanup. CUDA requires strict full GPU residency. Never publish a failed/aborted run as a completed result. A measured failed *task* within a complete agent benchmark counts against accuracy; it is not removed.

1. Export the private archive outside your repository:

   ```sh
   badgr enhance export --format json --file /path/to/private-badgr-export.json
   ```

   Choose the appropriate private ModelScout home if needed. **Do not copy the export to this repository.**

2. Find the private ID of the completed `scheduled-result` plan record in your archive. Resolve the exact public model repository, immutable source revision and quantization; independently compare the model's SHA256 or publisher artifact checksum. Use the SHA of the benchmark runner source that actually ran the benchmark, not the latest commit if the runner was older.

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

### Comparing observations across runner versions

The explorer has two distinct filters. **Exact protocol** includes the tested
Badgr commit and is required for ranking generation throughput or agent quality.
**Similar recorded workload (informational)** groups by kind and all public
protocol fields, ignoring the commit only to make side-by-side inspection easier.
It does not imply the evaluator or prompt construction is identical. The original
contributions, digests, and tested runner revisions are unchanged. Selecting a
similar workload clears the exact protocol selection and disables score ranking.

#### Why a future protocol v2 needs independent evidence

A commit can change selection logic without changing benchmark behavior, but
`automation.js` and `scheduled-workflow.js` also construct benchmark settings and
launch arguments. The current agent case digest tracks ordered IDs, versions,
seeds and fixture hashes, not the complete request/evaluator dependency closure.
The performance case digest likewise tracks case IDs, repetitions and seeds.
Excluding the orchestration files or accepting contributor-written evaluator hashes
would therefore permit false equivalence.

A defensible future protocol could isolate a versioned evaluator and canonical
request builder (including exact prompts, fixtures, scoring, tool schemas and
adapters, sampling/seed handling, timeout/retry policy, and runtime request
normalization). The runner would archive an effective workload manifest and the
evaluator fingerprint at execution, while recording the actual runner commit.
A trusted release job could recompute the evaluator fingerprint from the complete
reviewed source tree, dependency lockfiles and pinned fixtures at an immutable
commit reachable from a trusted release ref. Changes outside that proven closure
would preserve identity; any dependency or effective workload change would not.
Unknown source revisions or missing manifests must remain separate. No existing
v1 archive should be relabeled based on a retrospective guess.

For that future independent verification, keep untrusted PR contribution data
separate from trusted verification code. The existing PR workflow has read-only
permissions and no deployment token, but checkout/tests still execute the PR's
code. A v2 trust verifier should use trusted base/release code only, inspect
allowlisted immutable Git blobs as data (no checkout/execution of submitted code,
no arbitrary URLs or download of external executable files), bound size/count,
and perform schema validation before computing equivalence. Use protected main
branches/review, and fail closed for unknown or unavailable source commits. A
verified hash guarantees source/workload identity, not honesty or accuracy of the
contributor's hardware measurements.

### Explorer views and sorting

The default configuration view has exactly one row per contribution ID. It
combines only complementary observations already present in that contribution
(the same artifact, hardware, runner commit, runtime and measured configuration).
Runtime smoke remains informational. Quick, held-out and other quality suites
are displayed separately with strict/functional denominators and correct tasks
per minute. Held-out screening is distinguished from held-out execution. A
missing test or field is labeled not measured; no reason for absence is inferred.
If a filter excludes an observation, it is labeled filtered out. If more than
one incompatible observation belongs to the same bucket, no number is selected
or averaged; expand Protocols & provenance or switch to Raw observations.

Every result column can be sorted ascending/descending using the header or sort
controls. Missing values sort last. Manual sorts support a secondary column.
Best overall in a mixed view is **informative ordering only**: measured held-out
evidence, then held-out screening, quick/other evidence; quality and correct
tasks per minute within those broad tiers, followed by generation speed and
lower observed peak. This does not establish cross-protocol or cross-hardware
superiority. Only the selected exact matched protocol enables a matched
metric comparison. Headroom means recorded process ceiling minus observed peak,
not system free memory. Hardware memory measurement scopes remain distinct.

The Core column preset is the compact default, with hardware, model, runtime,
coverage, generation speed, TTFT, quick and held-out strict accuracy, and peak
memory. Speed, Quality, Memory and All metrics presets show supplementary
columns. A selected primary sort key (and manual secondary key) appears even
when it is outside the chosen preset. Expanded provenance preserves full
artifact, runner, configuration and protocol details without repeating them
in every numeric cell. The Raw observations view remains available.

### Domain capability scorecards

A guarded agent result may include an optional `domainScorecard` aggregate using
`domain-scorecard-v1`. The contribution schema remains version 1, so existing
contribution identities are unchanged. The nine fixed domains are Python coding,
programming, terminal, mathematics, science, offline web, benign engineering,
functional design and office. Each domain retains expected/requested/measured
counts, strict successes, elapsed time, strict rate, correct tasks per minute,
status and limited SHA-256 protocol fingerprints. No case IDs, prompts, answers,
logs, raw trials, free-text notes or source paths are published.

The converter requires the trusted evaluator bundled with this checkout and
reconstructs expected fixtures, corroborates archived trials and exact guarded
lifecycle, verifies dedicated promotion/planned case roster and compares the
archive's complete scorecard against independently computed aggregates. Its
dedicated budget must equal the baseline except for the specified output-token
minimum, and the physical runtime configuration must be identical. If the exact
fixture version or archive identity cannot be verified, conversion fails instead
of inferring historical categories. Archived legacy scorecards may appear as
legacy partial evidence only; a previously published result without a card
remains unchanged.

The dedicated screen has three fixed task families per domain, with a balanced
9/18/27-case budget. Unmeasured rows contain null metrics; partial tests are
explicitly labeled. Overall dedicated aggregates are informational; only fully
measured dedicated domain rows with identical row-level fingerprint and exact
runner commit can enter a matched domain comparison. The selector adds compact
strict-accuracy and correct/min columns, with the full scorecard available under
coverage. If multiple incompatible scorecards are present, inspect separate raw
observations rather than averaging them; a single dedicated card takes priority
over legacy partial evidence without combining results. These small deterministic
screens do not measure comprehensive expertise, subjective aesthetic quality,
live web browsing or real-world engineering judgment. Public schema validation
checks consistency but cannot independently prove another contributor's private
measurements.

### Professional-work tier (separate protocol)

`professional-work-v1` is a distinct dedicated agent result, with optional
aggregate `professionalScorecard` rather than `domainScorecard`. It covers eight
new domains: data analytics, spreadsheet/tabular operations, accounting, bounded
agent memory/state, reasoning/instruction constraints, French/English,
code maintenance, and document synthesis. The fixed corpus contains 24 tasks
(three per domain); a balanced 8/16/24-case study records actual coverage. It is
not an extension or replacement of recorded `domain-scorecard-v1` values.

The converter independently reconstructs the exact bundled professional
fixture roster and aggregate from the linked guarded run. This includes prior
message hashes for the memory/state cases, the separate promotion record,
fixed seed, exact launch profile and permitted budget increase. The archive
scorecard must match independently recomputed evidence; otherwise conversion
fails. No private traces, prior messages, case IDs, filenames, source paths,
arbitrary capability labels or free text are retained. The four explicit
unmeasured capabilities are multimodal interpretation, native XLSX rendering or
recalculation, cross-session long-term memory, and live web browsing. Spreadsheet
checks are deterministic tabular/formula contracts, not live Excel scoring;
memory checks concern bounded supplied context and tool state.

The UI selector includes both protocol rosters without merging scores. Complete
professional comparisons require the distinct protocol, identical complete row
fingerprint and exact runner commit. Partial, absent or mixed results remain
informational. Existing contribution and domain fingerprints are unchanged.

### Cumulative coverage resume: finalized cohort publication

`coverage-resume-v1` is a different observation scope: it accumulates distinct
cases across independently guarded loads in one private exact cohort. A single
lifecycle contribution cannot represent that cohort's peak memory, case coverage,
or execution provenance. The converter refuses unfinalized coverage histories rather than relabeling them
as one-run contributions. Finalized histories now use the distinct
`completed-guarded-coverage-cohort` evidence scope and one aggregate
`coverage-resume-v1` result. Existing basic/professional reports and IDs remain
untouched.

`verifyPrivateCoverageArchive(records,{runId,revision,artifactSha256})` in
`coverage-audit.mjs` is an offline, private-only audit. It rechecks the exact
trusted coverage runner source hashes, chronology, missing-case prefix, per-batch
trial references, independently reconstructed cumulative scorecard, all accepted
lifecycle cleanup and pressure checks, immutable artifact/revision, and consistent
recorded memory bounds. It calculates cohort maximum peak, minimum available
memory, and summed sample count; it refuses failed/incomplete lifecycle histories
rather than estimating. A private audit without finalization explicitly sets `publishable:false`.
Publication invokes `requireFinalized:true` and additionally checks the exact
trusted Git closure and post-cleanup immutable finalization chain.
No private cohort ID, instance digest, manifest, raw arguments, case/trial IDs,
paths, or detailed traces are returned. This is not an independent attestation
that a contributor's private history is authentic or complete.

The finalized publication contract implements these requirements; earlier
archives without the required source/finalization records remain ineligible:

1. The runner must independently identify its actual clean, immutable source
   revision (or trusted signed packaged-source manifest), not accept a user-entered
   commit. Capture the revision and content hashes of the full evaluator/runtime/
   scoring/fixture dependency closure, including lockfiles and runtime guard code,
   on every accepted lifecycle. Verify those hashes against trusted repository
   blobs before allowing publication. The earlier seven-file fingerprint alone is not accepted. The converter
   checks the archived actual clean commit against the trusted Git ancestry,
   enumerates the full tracked closure tree, verifies blob and SHA-256 hashes,
   and requires current trusted evaluator bytes to match before replay.
2. Persist an append-only batch finalization record after confirmed unload, with
   exact enclosing guarded lifecycle identity and immutable record digest, manifest
   fingerprint, previous accepted batch digest, ordered unique trial record
   digests, counts of attempted/measured/missing cases, and explicit rejected
   histories. The pre-persisted report excludes its own batch ID; the converter reconciles
   just that self-reference and verifies post-cleanup record digests, sequence,
   prior references, exact counts, and independent chronological replay. Missing
   records, forks, duplicate cases and rejected/failed histories fail closed.
3. Each accepted lifecycle must retain independently measured peak memory,
   measurement scope, ceiling, host/GPU reserve and minimum available memory,
   sampling evidence, residency, cleanup and no breach/swap/kill. Verify all
   accepted batches use the exact same model, immutable artifact/revision, actual
   runtime/executable/library/launch configuration, hardware, sandbox, workload,
   sampling and runner revision. Never substitute the last lifecycle peak for the
   cohort's observed maximum, or merge incompatible measurement scopes.
4. Use a distinct public evidence and protocol schema (`completed-guarded-
   coverage-cohort`, not `completed-guarded-lifecycle`), with only normalized
   public model/hardware/runtime fields, measured/expected/complete, accepted
   batch count, aggregate scores, public protocol fingerprint and cohort-wide
   memory (maximum observed peak, consistent ceiling, minimum available memory,
   verified sampling). Do not export any private instance identifier, cohort
   digest derived from it, private manifest, raw arguments, archive IDs or
   individual results. Preserve original one-run contribution IDs.
5. Rank cumulative rows only when every expected cohort case is measured, all
   accepted lifecycles are independently verified, and protocol/source and
   execution conditions match the comparison scope. Partial values may be shown
   with explicit denominator and status, never promoted to complete. Functional
   aggregate is null (not measured by the cumulative public contract). Keep basic,
   professional and cumulative scope filters separate.

For reproducible conversion, check out the exact archived runner source revision
from trusted Git history; an unrelated newer working tree is not a substitute
for its evaluator bytes. Verification is intentionally conservative and does not
prove a contributor's claimed private measurements independently of their archive.

### Inspect domain coverage

Expand **All-domain evidence matrix** below the benchmark explorer. It follows the
current explorer filters and shows the full domain/professional capability roster
without combining separate scorecards. Each row represents one public
contribution and exact scorecard protocol; the same model may appear more than once.
Dedicated, cumulative and legacy evidence can be viewed separately. A cell
distinguishes a protocol that excludes a domain, a planned but unmeasured domain,
partial evidence, a complete row, and a configuration without a visible scorecard.
The strict-success numerator and measured/expected denominator accompany every
observed percentage. Sorting by a domain is informational, with absent values last;
use the explorer's complete domain protocol selector for actual matched comparisons.
The matrix renders at most 250 filtered rows at a time and reports its full count.
The explorer's minimum strict-quality filter includes all observed agent-suite
aggregates, including dedicated and cumulative scorecards, but never unmeasured
zero-denominator results.

### Complementary baseline observations from a finalized coverage lifecycle

A completed guarded lifecycle can contain both its original performance/Quick
runs and a separately finalized domain coverage batch. The default converter
continues to emit the same canonical **coverage-only** contribution as before.
To export the distinct, complementary baseline observation, repeat the exact
command with `--mode coverage-companion` and a private review directory. Do not
remove coverage records or edit the lifecycle's linked report IDs.

This opt-in mode first replays the untouched, finalized coverage chain and
exact archived source closure using the trusted checkout (the runner source
must still match the benchmark's real commit). It then requires one linked
performance run and one Quick run on that same exact lifecycle, verifies full
hardware/runtime and configuration identity, checks unique immutable trial
links and reconstructs the published performance medians and Quick case
outcomes. A coverage-only or historical backfill lifecycle cannot recycle old
baseline scores. A failed, unfinalized, mismatched or incomplete baseline
fails closed. Native smoke remains informational; Quick retains the ordinary
matched-protocol status.

The result is one ordinary schema-v1 guarded-lifecycle contribution containing
only performance and Quick, with its own deterministic digest. Coverage is
not copied, merged or counted twice. Repeated exports of the same intact
lifecycle produce the same digest, not a new observation. Keep the existing
coverage contribution unchanged and review the separate companion summary;
do not add another copy of an identical ordinary contribution. No source
private record IDs, trial content, paths or prompts enter public output.

### Optional release dates and test times

The public explorer reads `dates.json` as optional, independent metadata. It does **not** modify the contribution JSON, contribution digest, measured values, comparison protocol, or rankings. A model date identifies the exact public tested repository and revision plus the named original model and a dated publisher release announcement. For a quantization, inspect the pinned model card to verify the underlying released model. Do not substitute the Hugging Face creation/update/commit timestamp, the quantization upload time, or the date of its upstream base model for a different fine-tune. If an authoritative release date is not available, leave the entry absent. These links and dates require human review; the static validator checks schema and correspondence, not remote historical facts.

A test time identifies an exact contribution ID **and** result protocol digest. It is the original immutable benchmark result record's `at` at synchronous completion recording (UTC), not the acquisition/cycle start, imported-file timestamp, publish time, or runtime duration. For a cumulative coverage result, including a complete Agentic rating, use the latest measured batch record's `at` within the verified finalized prefix, not another cohort or a later finalization. The optional converter flag `--dates-output <separate-review-directory>` produces a date-only review JSON alongside the separately generated contribution, after the same guarded archive reduction; it never publishes. Copy only reviewed date-only entries into the registry. Re-run the original converter and verify identical contribution ID before accepting metadata for an existing submission. No underlying private archive IDs, paths, timestamps of unrelated jobs, or raw evidence belong in Git.

Dates are shown beside the model in the explorer and domain matrix, sortable in both directions. A grouped configuration displays the latest known timestamp among visible observations, discloses partial date coverage, and lists individual test times in protocol details. Observation view displays per-result times. Unknown dates remain last in both sort directions. UTC is authoritative; the browser also shows local time for convenience.

### Decision view (display only)

The default decision view joins evidence by exact equality of the public model repository, immutable revision, artifact SHA-256, quantization, hardware profile, and every public runtime configuration field (including the complete runtime version/build). It does not claim private runtime or engine fingerprints beyond these public fields, nor create a new contribution. It never averages or pools scores across protocols, revisions, cohorts, or lifecycles. Each displayed metric is one original result; the report and source protocol are available in expandable evidence. If repeated results exist, a latest result is shown only when all competing record times are verified and there is one unambiguous latest timestamp. Otherwise values remain unknown/ambiguous and all reports remain inspectable. Memory shown is the selected report's measured memory, not a merged configuration peak.

Coverage progress is the measured/expected denominator of one verified scorecard/cohort, never a sum of unrelated studies. Configurations containing only coverage evidence default to hidden from the decision table; a visible count, a checkbox, the all-domain evidence matrix, and the individual-contribution and raw observation views keep every measured observation inspectable. Explicit domain/protocol filtering reveals relevant coverage-only configurations. The default decision order is informational (available held-out strict score, Quick screening, measured speed), not an overall rank or estimate of general intelligence. Partial domain observations display actual successes over observed trials and coverage against planned trials in neutral text. Only complete, exact-protocol domain evidence can enter complete-domain metric ordering; incomplete evidence remains visible but unranked.

### Agentic rating v1 (complete guarded cohort only)

For new `agentic-rating-v1` reference-harness cohorts, the explicit converter mode
`--mode agentic-rating` uses the same independent exact committed-source closure,
artifact, native-runtime, sandbox, cumulative finalization, resource-guard and
cleanup audit. It verifies all 54 unique case receipts and replays the 216
predeclared criterion checks against archived observation digests and native tool
events. The guarded complete output is a distinct matched protocol and contains
only aggregate counts, objective criterion rating, strict task successes,
balanced domain/difficulty summaries, tool/format/policy diagnostics and profile
fingerprints. A partial cohort must not be exported as a rank or converted to a
legacy coverage contribution; `summarizeAgenticProgress` exposes only bounded
verified progress status (not a contribution). No raw observations, state paths,
prompts, traces, private identifiers, hardware names beyond normalized public
device model, or environment credentials are exported. Review the generated
JSON before contributing as always. Standalone tests and simulated fixtures are
not public physical benchmark measurements. Pi, Nanobot, Hermes, OpenClaw and
OpenCode do not acquire public Agentic ratings through the reference exporter.

### Independent General and Agentic rating views

Complete Agentic contributions retain the agentic-rating-v1 schema and match
only the exact reference-harness protocol, comparison fingerprint, runtime
configuration and hardware. The separate panel shows the objective criterion
percentage (216 checks across 54 cases) and strict successes as a diagnostic;
it is excluded from Quick, Other, held-out and informal overall quality ordering.
No partial or non-reference harness rating is displayed. All-profile sorting is
informational only; the exact profile filter enables matched comparison.

General intelligence is an independent closed-book protocol: 54 direct cases
and 108 objective answer criteria, no tools or external network. It is **not**
an Agentic contribution or an IQ test. Export only a complete guarded cohort
via badgr enhance general-export --config FILE. Review the separate sanitized
observation against the exact model, runtime/source and contributing test
lifecycle UTC evidence, then place its canonical digest-named JSON (two spaces,
one trailing newline) in general-contributions/. The dedicated schema validates
the full roster, recomputes criteria and strict counts, requires matching exact
protocol, publisher model and pinned isolation/runtime, and rejects duplicate
cohort IDs. The static build loads these into the independent General table,
never existing contribution JSON, decision scores, or date registry. An empty
registry remains explicitly unmeasured. No synthetic fixture, partial cohort,
estimate, raw response, private archive identifier or invented test date belongs
in either public rating view.

### Model cards and immutable revisions

The leaderboard links to the public Hugging Face card of the exact archived artifact repository and, separately, to its immutable revision. The repository card may receive publisher updates; the pinned Files view identifies the original source used for the test. Historical links come from already validated contribution identities and do not alter any observation, metric, digest, or comparison scope. Local dashboard links require an explicit public, nongated discovery descriptor, matching full artifact checksum, and linked completed guarded lifecycle; unverified local aliases and conflicting source identities remain unlinked. No external requests occur when displaying these links.

### Architecture and runtime capability evidence

`architecture.json` is an additive, canonical metadata sidecar keyed by exact public repository, immutable revision, and full GGUF artifact SHA-256. The static build checks the shared Badgr collector schema, uniqueness, bounded size, and correspondence to existing validated benchmark observations (including General cohorts). It neither edits contribution hashes nor contacts Hugging Face at render time. The historical bootstrap contains independently checked pinned metadata for 18 artifacts. Parameter totals declared by a repository revision are explicitly labeled "(repo)"; routed active parameters, expert counts, and unsupported capabilities remain unknown without evidence. Model architecture and declared MTP/DFlash capability do not establish runtime use. Flash Attention displayed from archived launch configuration is **requested**, not independently measured effective state. No previously missing capability or quality outcome is invented. The architecture filter alters display only.

New guarded benchmark exports may include a canonical `.architecture/<contributionId>.architecture.json` companion in the contribution registry (General cohorts use their exact cohort digest instead). Publish the companion with its reviewed contribution. A companion is accepted only when its digest names a known observation and the entire model identity matches that observation. An unknown or malformed/orphan sidecar makes the static build fail rather than silently publish unverified facts. The reviewed `architecture.json` bootstrap is never overwritten by automatically collected metadata; mutually conflicting automatic rows for an unreviewed artifact are omitted, and identical evidence is deduplicated. No network lookup or score change occurs during the static build.

### What a Python strict-task score means

The dedicated `domain-scorecard-v1` Python group (including cumulative `coverage-resume-v1` reports using that fixture) is an **agent workflow** screen. Its three fixed tasks require native `write_file`, the saved Python file to pass independently executed hidden assertions, and an exact final `DONE` reply, along with any fixture preservation constraints. Failure of even one condition counts as a strict failure. Thus a measured zero strict-task score does not by itself establish that every generated code snippet was incorrect: the file/tool action, functional assertions and final-response format are distinct requirements. Partial coverage is not a full-domain percentage. Independent direct chat-only Python code generation was not measured by this protocol; a future direct-code benchmark must have its own protocol identity and measured outcomes. The historical counts, scores and contribution digests remain unchanged.

### Direct Python code generation (separate protocol)

The tool-free Python coding panel accepts only the exact independent
`badgr.python-coding.closed-book.v1` protocol: 12 source responses and all 36
hidden groups, tested after inference in a pinned isolated Python judge. The
model may not use tools or external network. Report hidden-group correctness,
fully correct functions and output-format compliance separately; do not pool
these with Agentic/General, the strict DONE-based Python domain, Quick or Other.

Only after the private code-owned archive has independently finalized all
12/36 from actual guarded native execution may an authorized operator review
`pythonPublicObservation` output and add its canonical digest-named JSON to
`python-contributions/` (two spaces, one trailing newline). That separate
registry rejects partial or duplicate cohorts, wrong model/runtime/protocol,
inconsistent counts, and extra/private fields. A genuine measured zero is
permitted; missing coverage is "Not measured", never a zero or estimated rank.
The schema validates consistency; it is not independent attestation of another
operator's measurement. No raw model code, prompt, outputs, sandbox markers,
private paths, or synthetic test fixtures may enter the registry. No automatic
publication/CLI is enabled by this source. Match exact profiles before ranking.

### Independent multi-engine observations

The separate `engine-contributions/` registry uses `engine-observation-v1`.
Never relabel legacy records or capability probes as new controlled results.
Only review actual guarded, independently reconstructed native evidence for a
supported proof lane. Canonical digest-named observation files carry exact
engine/runtime, artifact bytes, hardware/workload/effective-setting identities,
explicit comparison categories, statuses and null unavailable metrics. No raw
responses, prompts, host paths, endpoint credentials or synthetic fixture data.
Controlled rankings require identical artifact and common verified settings,
workload, hardware and metric measurement method. Best-achievable and
observational categories are informational, not combined quality/speed ranks.
See `docs/enhanced/engine-observations.md` for the proof and extension contract.
