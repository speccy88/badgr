# Bounded multi-engine research preview

Badgr's existing natural scheduler, watchdog, ownership and retention policy
remain unchanged. This independently reviewed **offline opt-in planner**
is disabled by default. Every output is previewOnly, launchAuthorized:false,
downloadAuthorized:false, measured:false. It never installs or downloads an
engine/model, starts a managed or attached runtime, changes another machine,
releases any unknown cleanup obligation or reruns a failed measurement.
Actual automatic dispatch must later use only the existing guarded
code-owned runner bridge, not this preview or a second runner. New engines
without actual supported native adapter/compatibility/watchdog evidence
remain unverified.

## Contract

planEngineResearch({inventory,hardware,candidates,history,settings,now})
accepts the normalized engine-platform inventory records, exact current
hardware identity and fresh host/device/disk/cleanup observation, and
bounded candidate/history inputs. Settings default enabled:false,
maxMemoryBytes:8 GiB (configurable), maximum four candidates, fixed cycle
and per-job runtime budgets, exploration fraction .25 and screening
quality floor .5. All numeric byte/time fields are exact nonnegative safe
integers. No inference from install-name hints, external API response or
a publisher model description. The current strict placement set is
single-device CUDA, Apple unified Metal or CPU; Vulkan/ROCm/specialized
runtimes remain explicitly unverified until a proper owned fit/guard
adapter exists. CUDA device memory and host RAM are never summed.
Independent host/device reserve and the 2GiB disk floor are enforced in
preview, and must still be checked by the real runner.

candidateIdentity(candidate, record, hardware) returns exact benchmark
key, experiment key (engine+artifact+configuration), comparison key and
control key. A candidate has:

- engineId and backend (exact advertised normalized backend);
- artifact {sha256,revision,format,quantization,weightBytes,metadataDigest}
  (exact pinned bytes identity, no path or model-name inference);
- configuration {parameters,optimizations,baseline}; typed scalar
  parameters only. Optional SSD storage has exact mode, maxBytes and
  initialCacheSha256 (static pin; dynamic starts empty). No arbitrary
  args, tensor split, CPU spill or cross-provider substitution.
- workload {stage,protocol,fixtureDigest,runnerSourceDigest,seed,repetitions,
  maxOutputTokens,comparisonMode,cacheState,warmupTrials,warmupFixtureDigest}.
  Screening and promotion identities are separate; promotion also requires
  exact screeningIdentity. Controlled and best-achievable fingerprints,
  cold/warm cache and exact warmup/repeats remain distinct, never pooled.
  Cold warmup is zero/null; warm requires a positive warmup and pinned
  fixture digest.
- compatibility {state,identityDigest,fit:{state,requiredMemoryBytes,
  placement},ownedLocal,watchdog,evidenceDigest,observedAt,
  estimatedRuntimeMs,optimizationEvidence}. These are **declarative
  preview inputs, not authorization**. The actual existing guarded bridge
  must compute/revalidate them from code-owned exact artifact hash/local
  ownership, installed native engine and fresh telemetry under its locks.

The closed engine-optimization-evidence module defines scope-bound
supported/default/configurable/unknown/unsupported states. Each optional
typed value must have exact model/artifact, hardware, backend and installed
engine binary/version/probe scope, proof digest, fresh time and allowed
value. Baseline explicit values require default evidence, changed values
require configurable evidence; advertised or generically supported alone
does not authorize variation. Current incompatibilities include quantized
V cache without explicit flash, batch/microbatch inversion, dual n-gram
modes, strict single-device weight spill/tensor split, and optimizations
without managed adapters. Cataloged MTP/DFlash/draft, paged/prefix cache and
expert streaming remain unknown/unsupported for scheduling until proper
typed native evidence and actual guard exists. Effective optimization
remains unverified until actual measured runtime proof. Static SSD cache
requires exact cache digest, dynamic starts empty, size cap preserves disk
reserve plus operational headroom.

History rows have exact key/experimentKey/comparisonKey/controlKey,
engineId, stage, baseline, status, observedAt, archive
{id,digest,guardDigest,cleanup,comparable}, and metrics. Only guarded
completed comparable, complete expected denominator, positive token
throughput/elapsed/peak memory and actual TTFT enter comparisons.
Failed, invalid, interrupted, active and ambiguous prior rows are
categorically separate, unmeasured and never silently replayed. A deferred
record may be reconsidered only with exact no-child evidence, expired
backoff and materially changed compatibility evidence. It is not a failed
benchmark score. Legacy/invalid/missing facts do not fabricate proof.

## Search

A bounded baseline exploration portion round-robins verified engine
families, prioritizing least measured baseline engine inventory and larger
admissible capacity within a lane (not inferred quality). Actual measured
screening quality and speed select promotion; new optimization config
requires a matched exact baseline screening control. Total selected count,
estimated runtime and memory limits always apply. No forced fallback.
Unknown health or cleanup yields safe no-op only in this planner, not a
new global pause/hold mechanism; a different machine's hardware identity
is independent.

enginePareto reports only matched hardware/artifact/workload and semantic
sampling/context groups with complete measured denominators. Pareto
objectives maximize strict correctness and throughput, minimize TTFT and
peak memory. Ambiguous duplicate or >256-row groups are not ranked.
engineRegressions compares exact same engine/control group baseline with
optimization and reports observed deltas, not unsupported statistical
significance. Cross-engine matches require the same exact artifact and
protocol; different formats/quantizations or cache/workload modes are not
normalized into a fake quality score.

nativeEngineConfigurationPreview reuses the existing llama.cpp
planConfigurations and its installed-help native enum checks and advisory
fit; it cannot infer support for another engine. The opt-in
previewEngineResearchSchedule method uses the existing runScheduled
read-only dry-run interface with review-only decisions, never
benchmark-local or any executor callback. CLI adapter integration is
separate; no settings/state or ordinary runtime behavior is modified here.

Tests are synthetic, run with
node --test packages/badgr-local/tests/enhanced-node/multi-engine-research.node-test.js.
They validate budget, exact identity, unknown/fit/guard/cleanup, no
fallback, duplicate versus prior failures, baseline/screening progression,
engine-diverse exploration, SSD bounds, matched Pareto/regression, exact
optimization states/values/incompatibilities, independent workload modes
and existing scheduler dry-run without files or execution. Production
engine support and actual measurement are not established by these tests.
