# Multi-engine observation evidence v1 (source-only foundation)

The existing Badgr observations remain intact. No historical contribution, date,
architecture sidecar, objective quality record, or native artifact is converted
into an engine-controlled comparison simply because its engine name is known.
The existing `records.sqlite` envelope schema stays at v1. All new local data is
additive, bounded, immutable `plan` payloads with explicit subrecord version;
there is no migration DDL, copying of local raw logs, or rewrite of old rows.

## Identity and states

`engine-observation-contract.js` validates exact project/engine ID (not a display
alias), runtime version and mapped executable/library digest, placement backend,
format, quantization, publisher repository+immutable revision, artifact bytes
and SHA, tokenizer identity, hardware role/device topology (sanitized numeric OS release, CPU model/core counts and ISA roster, per-device driver/PCIe generation and lanes, cores/unified fields where actually reported), context/sampling/
workload fixture and runner-source digests, requested and actually effective
configuration and optimization proof. The code-owned capability registry has a
broader declared vocabulary than the positive benchmark proof registry. A
probe or installation hint is metadata, not admission or physical performance.

States are measured (all exact planned cases), partial (measured subset), failed
(actual linked cleaned failed lifecycle), unsupported (explicit positive
capability-denial proof), and untested (reservation only). Each unavailable
metric has null value/method and zero sample count, with a categorical reason.
A numerical zero is never substituted for an absent measurement. Exact native
first-token latency, first streamed content latency and actual token-event
interarrival are distinct fields. Device process high-water, Linux host RSS,
macOS host physical footprint and model allocator high-water are distinct
methods; memory scopes are never substituted. Energy and allocator observations
stay unavailable until independently proven. Existing objective quality
protocols remain separate; inference-only observations cannot create a quality
score.

## Comparison contracts

`controlled` requires full measured cases with a supported actual native proof
lane, exact same model artifact bytes/format/quantization/tokenizer, complete
normalized effective settings, same backend/hardware/workload/template/seed and
no-optimization semantic digest. Unknown stable CPU/OS or relevant CUDA driver/PCIe topology is null and downgrades a requested controlled study to observational, not a controlled score. No identity is inferred from a GPU marketing name. Different engine/build identity is the
independent variable. Per-metric comparison additionally requires the same
measurement method and full comparable sample counts (whole-session peak scope
has one measurement). The public/terminal views only describe a matched engine
comparison when at least two distinct engine/build identities are present and
an exact profile is selected; unavailable values sort last and never rank.

`best-achievable` has a distinct information-only comparison profile: same
publisher model revision, hardware/workload, objective, memory/time/quality
constraints and predeclared search-policy / candidate-set digests. It is NOT
an optimum claim or a pooled cross-format rank. Version 1 has no independently
verified tuning winner proof; a future reviewed bounded search protocol must
prove every eligible candidate and objective before such a claim. Observational
profiles likewise remain information only. Exact digests are machine identities,
not human-visible labels or sort substitutes.

## Private persistence and future runtime integration

`engine-observation-archive.js` consumes the existing append-only Store API
without changing `store.js`:

- `archiveEngineCapability` persists only normalized read-only inventory or
  pinned-executable capability advertisement; installation paths, endpoint,
  shell stdout, declarations/notes and secrets are excluded. A declared engine
  is not a benchmark result. `reserveEngineObservation` records exact identity,
  source and scope without starting anything.
- `appendEngineStatus` / `exportEngineStatus` reconstruct separate categorical
  statuses from exact reservation and at most one capability or cleaned failure
  lifecycle, no nonmeasured numeric values. Explicit unsupported evidence is
  required; absence of backend advertisement alone is unknown/untested.
- The initial positive proof lane is deliberately **Linux managed llama.cpp
  CUDA/CPU inference with immutable public GGUF**. Other known engines/formats,
  attached endpoints, MLX and macOS stay unmeasured in this protocol until a
  separately reviewed actual native capability/artifact/runtime/guard evidence
  handler exists. The contract is versioned and can be extended by proven lanes.
- Future code-owned runner must archive `engine-observation-run-v1` with exact
  `identity`, comparison category, `sourceBefore`, actual immutable publisher
  `artifactProof` (including tokenizer digest and catalog evidence), mapped
  `engineFingerprint`, actual guard policy, `settingsEvidence` readbacks,
  `workloadEvidence` with full predeclared ordered request roster/digest,
  `samples` exact envelope references and existing scope (`scheduled:true`,
  `scheduleRunId`, `automationIdentity`, `artifactId`). Per-sample rows are
  `engine-observation-sample-v1` with canonical case/repetition IDs, immutable
  request/response digests and exact typed native metric counters/methods; no
  raw prompts, answers or logs in the public projection. Producer must actually
  verify those private receipts at execution boundaries; schema consistency is
  not cryptographic attestation of an arbitrary caller's records.
- Existing actual `scheduled-result` lifecycle must contain core `engineEvidence.platformNativeIdentity` with `state: verified`, exact actual mapped executable SHA and library roster, and `sourceDigest=stableHash(sourceBefore)`, in addition to binding run envelope digest,
  engine build digest and effective settings digest, contain exact linked report
  ID, positive clean guarded completion, detected hardware, actual native
  runtime version, strict CUDA full residency if relevant and actual guarded
  memory measurements. Source proof is independently captured after cleanup.
  `appendEngineFinalization` replays every bounded sample and derives metrics;
  `exportEngineObservation` independently reconstructs them from immutable refs.
  Partial safe observations remain explicitly partial and unranked.
- `importExternalEngineObservation` stores validated public summaries under a
  **separate external record kind**; they never satisfy local guarded proof.
  `listEngineArchive` (owned/external separately), `listEngineStatuses`, and
  `engineObservationTableRows` provide bounded read-only API / terminal
  projections. Future CLI/API/dashboard should consume these instead of asking
  the user to edit JSON; current CLI, scheduler, download, or retention paths
  are untouched. No native execution adapter is registered by this module.

## Public registry and UI

`engine-observation-registry.mjs` loads only schema-validated, canonical two-space
JSON with trailing newline and exact digest filename from the independent
`engine-contributions/` directory. It rejects duplicate lifecycles, extra fields,
wrong scope, raw prompts/code/paths, invalid versions or fabricated aggregate
comparability. It adds only a separate `engineObservations` property to the
static registry; existing records remain byte-identical after removing that new
property. Currently the registry is empty and no synthetic tests are published.

The compact dark-theme panel displays existing actual legacy observation counts
by recorded backend and labels them historical, not new cross-engine rankings.
The new table and controls are hidden until verified independent data exists.
Filter comparison category and exact human-readable profile separately; choose
metric and sort direction, missing values always last, no cross-protocol rank.
Status, coverage, actual date UTC, model card and quantization remain visible.
No automatic publication or hardware dispatch is enabled by these files.

The measured-only engine/model matrix is a separate collapsible view driven by
actual archived metric reports. Rows group only exact artifact identity
(repository, revision, artifact SHA and quantization); backend columns separate
legacy from independent observations. A cell shows its actual report(s), never
a mean, pooled score, inferred best or cross-protocol rank. Multiple exact
configurations remain inspectable, with explicit display bounds and filters for
model, recorded backend, metric, workload and evidence lineage. The existing
legacy TTFT field does not become exact native first-token latency, legacy
agent strict outcomes never become direct Python/general intelligence, and
legacy guard memory peaks are contribution-level only with recorded scope, not
assigned to a particular inference or task. Legacy format is not asserted
when absent from the old schema. Missing pairs are explicitly "No measured
report"; empty filtered matrices hide their table and do not imply incompatibility.
