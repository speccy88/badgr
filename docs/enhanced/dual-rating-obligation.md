# Dual-rating artifact obligation (source-only foundation)

This module is intentionally not connected to automatic scheduling or deletion. It represents a single exact selected, eligible, immutable artifact's independent Agentic and General obligations, before any automatic retention step. The two lanes carry different fixed protocol and configuration digests, 54 expected cases each, exact revision, descriptor, source, hardware and runtime evidence. The cutoff forbids new reservations; it does not certify cleanup or release a hold. A completed or explicitly incomplete disposition remains independently reported and cannot be substituted for an overall rating.

The caller holds both existing automation and schedule locks, runs `inspectDualObligations`, constructs an open/reserve/settle/close event, calls `nextDualHeads` to validate before writing, appends exactly that archive envelope, then atomically persists the returned heads. A crash between these operations is an orphan and blocks all release/dispatch. Unknown cleanup, malformed or missing evidence, duplicate/cross-lane identities, chain drift, overflow, or missing state pointers fail closed; there is no automatic recovery or deletion. Current workload key excludes expiry/catalog receipt, so changing the time window cannot reopen an already journaled scope.

**Trusted proof adapter contract:** `verify.selection`, `verify.cleanup`, and `verify.terminal` are code-owned synchronous resolvers, not configuration or model output. Each receives the exact hash-verified referenced archive row, the expected typed projection, and store. Return an independently reconstructed projection exactly matching the expected artifact/revision/scope/source/hardware/lane/configuration/runtime/dispatch/settlement fields. Never echo `expect`. Missing adapter throws or returns mismatched facts, and replay remains blocked. The test adapter is synthetic only. Before integration, implement selection validation from the existing verified catalog and fit path; cleanup from exact linked lifecycle and no pending/unknown-cleanup state; terminal from `recoverGeneralCohort` or `verifyFinalizationChain` with exact manifest/protocol/config proof, accepted cases and confirmed cleanup. Ineligible/cutoff/quarantine need explicit archive-backed evidence of incomplete accepted cases and no unresolved work. A planner output alone cannot be a terminal receipt. Do not conflate unfinalized raw observations with accepted measured cases; preserve raw archive separately.

The existing deletion proof remains independently mandatory. `dualRetentionDecision` is only a veto on an immutable filtering snapshot; use `freshDualRetentionDecision` under locks immediately before any real transfer/unlink, rechecking after awaits. It does not grant unlink authority. Union with existing Agentic/domain/practical/staged holds, best and pending ownership checks; connect every destructive path (ordinary retention, cache pressure, historical cleanup, explicit operator paths), then prove no concurrency or stale proof through integration tests. Stop at the bounded 1000-event archive limit rather than truncating; a future reviewed migration can extend or compact immutable closed history without losing tombstones. No model downloads, configuration changes, scores or live state changes are implemented here.


## Independent native archive resolver (source-only)

`dual-rating-evidence.js` is the first code-owned read-only adapter. It recovers
General through `loadGeneralCohort` + `recoverGeneralCohort` (which revalidates
each finalization/request) and Agentic through both `verifyFinalizationChain`
and `recoverCoverage` + rubric recomputation. Their accepted case ID sets and
counts must agree. It does not read a cached score as evidence. The returned
facts contain no rating; full means exactly 54 accepted distinct cases and
all objective denominators (108 General / 216 Agentic), never a quality
threshold. True zero can be a complete measured cohort. Raw unfinalized
General answers, duplicate/missing/altered evidence, mixed runner commits or
protocol, and unexpected/invalid Agentic rubric evidence fail closed.

This initial **dual** resolver requires Linux x64, one dedicated NVIDIA GPU,
exact official b13688 executable/resolved libllama, full CUDA residency, clean
native lifecycles with at least three samples, 8 GiB ceiling, no own/global
swap, actual hardware and runtime match, and unchanged exact runner source.
General additionally verifies fixed C4096/batch256/f16 KV/sampling, exact
closed-book launcher/filter and publisher metadata. Agentic independently
requires exact reference framework/rootless Podman and all per-module runner
hashes matched to the archived full source proof, full GPU actual config,
all fixture fingerprints and effective budget. This is a deliberate narrow
reference for both lanes, not support for arbitrary runtime/Mac/Windows.

Use `dualPublisherDescriptor` (public immutable repository, quantization,
filename, bytes, SHA, revision) and `dualRatingScope`. The latter is a separate
dual-only identity, **not** the existing ordinary Quick optimization scope.
It binds descriptor digest, source proof hash including commit, hardware
profile hash, and both lane-specific protocol/config/runtime digests and
54-case expectations. General config/runtime are the exact native cohort
digests; Agentic config hashes fixture fingerprints, budget, adapter and
sandbox, runtime hashes actual engine/launch/arguments/residency. Do not
select a different native engine or change source mid-cohort.

For later dispatch integration the code-owned caller must append a single
`plan` row `{kind:'dual-rating-reservation-proof-v1',schema:1,dispatchId,plan}`
before executing the reserved native run. The inner plan contains exactly
artifactSha, revision, descriptorDigest, scope, sourceDigest, hardwareDigest,
lanes, lane, configDigest, runtimeDigest, catalogReference, catalogEvidence,
expectedCohortId (null only for initial dispatch), batchOrdinal and batchCaseIds. Recompute the catalog row
and variant digests via the real publisher catalog, compute `planDigest` as
`stableHash(plan)`, use the exact journal reservation and set the existing
scheduler `automationIdentity=dispatchId`. Never invent a relationship to a
legacy lifecycle that lacks this binding. A settlement references the actual
immutable scheduled-result, not a declaration. Resolver revalidates the
single exact reservation, its publisher and scope, linked finalized batch,
accepted cohort and lifecycle and returns the independently derived projection.
The actual dispatch runner must additionally hold both existing locks.

The terminal proof reference is an actual finalization archive row. Recompute
the cohort and independently revalidate every settlement against its
reservation; all accepted finalized lifecycles exactly covered, no repeated
or foreign dispatch, no cross-scope or publisher substitution. Return the
actual count and complete or cutoff-incomplete disposition. The journal
itself independently forbids cutoff-incomplete closure before the authorized
epoch expires or while a child reservation is pending. A cutoff never yields
a complete score and no quality-based deletion is introduced. Existing
retention policy remains independent.

## Code-owned automatic selection and prelaunch proof (source-only)

The existing historical automation-cycle records do not record the manual-model
override at the dispatch boundary and are written after retention. Never infer
a natural automatic choice retroactively. `createDualAutomaticDecision` is
intended only for the future actual automation loop after the existing ordered
selection and exact choice of configuration, with the real candidate object,
current archive catalog/hardware rows, and actual manual request state. It
revalidates the unique official immutable public GGUF descriptor, role, metadata
and candidate admission, ordinary workload scope and actual configuration key.
It does not rank or select a replacement. It independently recomputes ordinary
fit and fixed C4096/f16/batch256 safe fit, host staging and the same <=8 GiB cap.
Natural safe-fit or maximum-capacity ordinary settings and balanced cache/flash/
batch configuration choices are admitted only with exact choice/fit receipt;
context/Taguchi studies, SSD mode, manual model override and incomplete metadata
remain unsupported in this first dual path. This is not a change to ordinary
automation preferences.

The future dispatcher must append the actual automatic decision receipt
`dual-rating-automatic-decision-v1` from that trusted code path, then verify the
already local **sole Badgr-managed** exact artifact. `collectDualOwnedLocalProof`
uses canonical downloader dry-run only (no transfer), exact current ownership
ledger, real regular-file identity and full publisher checksum, bounded complete
local GGUF file type and unchanged metadata. Its archived
`dual-rating-owned-local-proof-v1` has no path or raw file contents. Opening an
obligation without this exact already-local reference is denied. Keep the future
actual file revalidation under both locks before each dispatch; the historical
receipt alone is not evidence that bytes are still present.

`collectDualStaticNativePlan` verifies the current clean source closure, installed
official b13688 executable/resolved libllama capability and bounded Linux linked
engine libraries (same pinned installation, full SHA-256), actual help/device
flags and the explicitly approved already installed rootless Podman reference
image via the real `PodmanSandbox.verify()` isolation probe. No model is loaded,
no image pull or external network is performed. Static linked libraries are an
expected native identity, **not** proof of actual mapped libraries. If a
runtime loads a different dynamic library set or configuration, refuse before
inference. Keep one identical clean source commit pinned until both lanes
settle, even while separate public data commits advance.

Archive the exact static native plan and local/decision receipts; then
`createDualSelectionPayload({store,decision,native,local})` returns the immutable
selection payload. `resolveDualSelection` reconstructs eligibility, source,
hardware, publisher and both lane protocol/config/runtime digests; no caller
completion or eligibility field can stand in for those references.
`dualModelAlias` derives a safe stable alias from the exact repository basename
and quantization, matching the scheduler's pinned text-only decoder suffix
where applicable (use the base alias before the scheduler adds the suffix).
The publisher descriptor remains the full exact repository/revision/SHA.

After the actual next-case planner, `createDualReservationPayload` builds the
exact immutable plan, including batch ordinal and canonical case subset,
expected cohort ID and both configuration/runtime identities. Under both
existing locks, append this exact reservation then journal reserve and persist
heads; any orphan blocks until reconciliation. Use `automationIdentity=dispatchId`.
The future scheduler **must call** `assertDualPostLoadIdentity` after verified
owned guarded native load and actual mapped engine/isolation or reference
sandbox proof, but **before the first inference**. It independently checks all
binding fields and the exact next ordered missing-case prefix against the
recovered finalized cohort. After cleanup, actual General attempts must be a
prefix of the reserved roster; Agentic planned cases exactly match, attempted
a subset, and independent finalization proof remains required. An unverified
or mismatched runtime is not a scored result.

**Not yet an executable automatic path:** none of the receipt creators,
pre-inference check or retention journal is wired into live automation. No-child,
unknown cleanup, quarantine, ineligible and no-obligation closures are refused
until separate independent exact evidence adapters exist; unsupported platforms
or specialist roles must not open the dual obligation. Do not deploy a partially
wired hold that cannot settle a legitimate failure/cutoff. Future integration
needs the code-owned natural-selection capture before ordinary retention,
verified current local file and native plan, archive/journal/state transaction
under existing locks, exclusive next-batch dispatch with exact post-load checks,
actual terminal cleanup/no-child proof, and a fresh union retention veto at
every deletion/reacquisition/owner-release boundary. No automatic scheduler or
state/retention changes are included here. Unit fixtures exercise entirely
synthetic archived native evidence and selection/fit chains; no inference,
physical probe or score publication has occurred.
