# Synthetic long-context capacity study

This is a separate opt-in quality/latency protocol, `long-context-retrieval-v1`, fixture version 1.0.0. It does **not** replace the native pp/tg throughput benchmark, deterministic agent task success, or supplementary AI quality rubric. It does not establish a model's general maximum context capacity.

## Workload

The generator builds original fictional maintenance ledgers containing varied, structured factual records (assets, permits, revisions, approved versus archived status, codes, quantities, ceilings, locations and annotations). It inserts exact target evidence at reproducible early, middle and late record positions. Archived decoys carry the same target identifier but obsolete values. Two task variants are evaluated:

- **Retrieval**: find the APPROVED asset with an exact synthetic ID and return its inspection code and approved quantity.
- **Two-hop retrieval**: locate the APPROVED asset, follow its permit key into a separate distant ledger region, and return the current permit's clearance code and ceiling rather than the asset's own fields.

The model receives the fictional system instruction, ledger and question, but not the expected answer. The exact validator accepts only a flat JSON object with the requested keys and correct types/values, no extras, duplicate keys or abnormal finish reason. Partial field accuracy is recorded separately. Ground truth, seed, variant, position and fixture are deterministic. Exact source record positions and record fractions are recorded; these are **not guessed token offsets**. Unique deterministic case references at the beginning of each ledger reduce shared long prefix caching between lengths/positions but do not establish cold-cache performance.

The default curve uses increasing target input fractions 0.35, 0.525 and 0.7 of the requested context band, with two independent deterministic seeds, both variants, and all three positions: 12 trials per length, 36 total. An explicit one-band experiment is supported to limit time, but does not establish a cross-length curve. Increase `cases` to 3–5 independent seeds for more evidence (18–30 trials per length). Small context bands may be insufficient for the minimum ten factual distractors and source records, or for the reserved generation budget; report that limitation rather than pretending to test context retrieval.

## Exact context accounting, no estimated prompt tokens

The loaded runtime must expose a verified native token counter. The built-in tokenizer adapter uses the same authenticated loopback llama.cpp server and model configuration as inference:

1. Prefer [`POST /v1/chat/completions/input_tokens`](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) (native chat-template-aware token count on builds exposing it).
2. On older builds where that route is absent, use documented [`POST /apply-template` and `POST /tokenize`](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) with the full template request and native `add_special:true, parse_special:true` tokenization. Different native template/BOS behavior may make inference usage disagree; such observations are explicitly unscored, not "approximately verified."

A bounded search varies the number of complete factual records until a **measured native** input count is close to, and never over, the target. It does not infer tokens from byte or character length. Each candidate must leave the requested generation allowance and safety margin (defaults 128 and 32 tokens) inside the declared configured context budget. Actual preflight token count and target slack are recorded. Token search is capped by calls, elapsed time, number of records, input bytes and token response bytes; a threshold too small or not reached is unscored.

Inference then must report both prompt and output token counts. Its reported prompt count must equal the preflight native count **exactly**, output count must fit the reserved generation budget, and combined prompt + generated output must not exceed the configured context. Reported truncation, absent/mismatching counters, unsupported native tokenizer, unexpected tool output, overflow and runtime failures are unscored. This deliberately rejects uncertain cache-only counters, silently changed templates or possible truncation instead of claiming a long-context pass. The configured context value is supplied from the already-guarded backend launch configuration; it is not proof of the actual maximum supported context. Exact prompt token reconciliation and retrieval success are evidence only at the measured input lengths.

The native routes are documented upstream, but a fork/engine build (including Prism) may not expose them or may differ in BOS/template accounting. This implementation has **not** been run against a physical Prism/CUDA or MLX model. It checks endpoints and counters rather than inferring support. MLX, Ollama or another runtime without a verified chat-tokenizer adapter currently report unsupported, unless a trusted native counting implementation is explicitly supplied; do not substitute guessed token lengths. A future verified adapter must return actual full chat token count, source and engine/version metadata, and the inference usage still has to reconcile.

## Invocation

Use the already loaded, authorized backend under its existing scheduler memory/thermal/cleanup watchdog. This module never loads, unloads, pulls, forces, launches or reconfigures a model, reads model files, executes a host command, sends an external API request, or executes tools.

```js
import {runLongContextStudy, LONG_CONTEXT_PROTOCOL}
  from './packages/badgr-local/src/enhanced/long-context.js'

const result = await runLongContextStudy({
  backend,                    // already loaded, owned, guarded runtime
  contextTokens: 8192,        // exact guarded launch configuration
  contextStudy: {
    protocol: LONG_CONTEXT_PROTOCOL,
    targetContextTokens: 8192,   // <= guarded loaded context
    promptTargetFraction: .7,
    cases: 2,                   // independent seeds per variant/position
    seed: 42,
    maxOutputTokens: 128,
    safetyMarginTokens: 32
    // promptTargetFractions: [.7] // optional one-band screening
  },
  requestSettings: {temperature: .2, top_p: .95, top_k: 20, thinking: false},
  signal: watchdog.signal,
  timeoutMs: 120000,         // each inference
  maxStudyMs: 300000         // overall tokenization + inference budget
})
```

The caller should adjust overall time budget to the actual hardware speed and reserve enough time for guarded runtime cleanup. A complete default curve can require 36 real inferences (long prefill on constrained GPUs), so it is deliberately bounded and may return partial. Never fabricate the missing trials. The existing context configuration/sampling planner owns runtime launch and validation; this module is observational and uses the exact supplied sampling settings, not a Taguchi sampling sweep itself. Taguchi orthogonal-array experiments at a validated fixed context band can use the same workload, but the capacity curve (varying prompt length) is a separate protocol dimension. Record and compare matched fixture digests, exact token lengths, seed, configured context, sampling profile and version.

`buildLongContextWorkload()` and `runLongContextCase()` support individual evaluation. Direct case execution accepts only an immutable in-process workload built from the original synthetic generator and a verified token counter. The scheduler should use the built-in native adapter. An injected test tokenizer/backend is only for deterministic software tests, not hardware claims.

## Interpretation and comparison

Each result identifies the protocol, fixture version, seed, variant, needle position, exact fixture and answer hashes, context configuration, sampling, native token count, actual runtime input/output tokens, prompt and total context occupancy, latency/TTFT/prefill/decode where reported, exact strict correctness and per-field accuracy. Raw long prompts, expected answers and model text are not included in returned study records. The build function retains them temporarily in memory for inference/independent validation.

Results are grouped by actual target band, variant and position. A measured wrong answer counts as incorrect, whereas absent proof of prompt token accounting is **unscored**, not an accuracy zero or a success. Latency includes runtime/network scheduling and may reflect cache reuse; it is not a verified cold-start token rate.

The conservative `validatedThreshold` is the highest **consecutive** fully measured and all-strict-correct target bucket, requiring both variants, every position, and at least two independent seeds. It includes actual native/runtime reconciled prompt-token range. Use the **minimum** of the range as the conservative observed reliable prompt capacity, not the target fraction, configured window, maximum supported tokens, or input+output budget. A partial study may have a passed lower bucket but its overall `contextEvidence.verified` is false; do not treat a partial threshold as an automatic ranking/optimization acceptance. A complete curve can be verified but yield no reliable threshold because accuracy failed. The all-correct requirement is a deliberately cautious screening heuristic, not a statistical confidence guarantee.

`compareContextObservations(a,b)` refuses comparison unless both have verified actual accounting and exactly matching comparison fingerprints (protocol, fixture digest, context width, exact input tokens, generation reserve and sampling). Different tokenizers can require different numbers of distractors to reach a token target, yielding different workload digests; equal nominal context does not make them matched. Do not rank this synthetic capacity curve against historic 27/36/18/120 agent results, the old deterministic short-context suite, open-ended judge quality, or incomparable runtime smoke runs.

## Validation

```sh
node --test packages/badgr-local/tests/enhanced-node/long-context.node-test.js
```

The regression tests use explicit test-only token counters and mock backend/HTTP responses: they verify deterministic data, target token budget search, native endpoint parsing/fallback, exact occupancy reconciliation, position/seed coverage, strict scoring, cancellation, and conservative threshold logic. They do not establish native route availability on any installed Prism build or physical model's context capacity. A real run must use the actual existing guarded native backend, confirm exact native and runtime token counts, and report the resulting measured capacity separately.

## Adaptive context capacity review (advisory, no execution)

`badgr-local enhance context-capacity-plan --config FILE --dry-run` reads a bounded JSON document: `{model,hardware,runtime,scope,settings,prior}`. The model and hardware shapes are the same as the existing fit estimator. The required scope is an exact SHA-256 artifact, workloadScope and studyGroupIdentity (all 64 hexadecimal characters), with `prior` existing exact-scope context-study attempt exports. Exported rows are consistency-checked, not independently authenticated. This command never opens an archive, launches, downloads or authorizes execution.

The review exposes 512, 1024, ... through 1,048,576 tokens, plus exact user/publisher endpoints inside the reviewed range. An advertised window is not an accepted input, a fit estimate is not observed residency, and a context configuration is not the measured prompt token count. The current guarded long-context protocol still caps **execution at 131,072**. Larger bands remain explicitly not-yet-supported; a runtime capable of 256K+ needs a separately reviewed protocol with adequate record, tokenizer response, bytes, and time budgets. Tiny bands may not satisfy the existing fixture's generation reserve or factual distractor minimum. No heuristic token counts are accepted.

The planner selects only the next ascending unattempted, metadata-complete, advisory-allowed supported band. A suggestion is not a scheduler reservation. All actual execution still requires the normal exact owned scheduler/fit/guard checks and separately reverified archive evidence. It consumes the existing three-fraction, two-seed, both-variant, three-position protocol; a complete band requires every exact case, actual native tokenizer counts reconciled with inference usage, independent workload digests, positive latency, clean sampled lifecycle, zero extra swap and (Metal) pageouts, and confirmed cleanup. It records configured context, observed accepted/fit/stable status, strict usefulness, practical p90 latency, and conservative actual prompt token range. A clean guard alone does not establish a stable context: clean failed-load, missing, incomplete and unverified actual context studies retain unknown stable status, while a separately reported guard-clean status describes the lifecycle. A failed accuracy or practical threshold is not a memory failure; unverified or duplicate history is not an accuracy score.

Settings are bounded: maxTrials (1–12), maxStudyMs (1s–1h), remainingMs, cleanupReserveMs (at least 60s), practicalP90Ms, min/maxContextTokens and the normal fit estimator configuration. Stop on exact prior guard breach, incomplete/unknown/unmatched proof on the selected scope, failed quality/latency, duplicate attempts, a static policy ceiling, or exhausted budget. No automatic retries, no assumed cold cache, and no relaxation of memory safety. This is a planning/analysis entry point, not yet wired to automatic campaign dispatch.

## Archived performance and exact replay

Each length band, position, and task variant now reports independent sample
counts and distributions (minimum, maximum, mean, p50, p90) for observed output
length, prompt/prefill latency and throughput, decode latency and generation
throughput, alongside end-to-end latency and TTFT. A missing native metric has
`n: 0` and null statistics; no token rate is reconstructed from a missing timer.
These are measured report fields, not cold-cache guarantees or a new
cross-context rank.

The existing scheduler still uses precisely the 36-case, three-length, two-seed
protocol and unchanged launch, watchdog and duration limits. It now replays the
exact unique requested case roster, native/runtime token counts and occupancy,
sampling and comparison fingerprint before marking a context report matched.
A summary-only `completed` or `verified` flag is insufficient. Adaptive and
staged capacity summaries reuse this consistency replay, recompute the
consecutive reliable threshold from exact cases, and require the existing full
clean sampled lifecycle and exact scheduled study identity. Old incomplete or
summary-only records remain visible as unverified evidence; they are not wrong
answers, zeros, or rewritten historical observations. Genuine measured wrong
answers remain measured. The replay is internal consistency checking, not
independent hardware attestation; no new context job or data publication is
enabled by this change.

### Partial observations (descriptive only)

An exact exported partial run with a clean matching guard can retain its measured
case evidence. `context-capacity-plan --dry-run` exposes `partialObservation`
(and context study summaries expose `partialObservations` when the report is
present). Replay requires an exact ordered prefix of the planned case roster;
scored cases must pass the existing token/accuracy/fingerprint consistency
checks. Unscored attempts and never-attempted cases are counted separately;
missing measurements have null rates/metrics, not zero. Counts and observed
latency/speed are per requested length, position and variant. Partial correctness
rates describe only measured cases, not the requested complete trial population.
These are caller-export consistency checks, not authenticated archive evidence,
rankable results, verified complete context capacity or a basis to advance the
adaptive ladder. Existing full-study admission and scheduler behavior are unchanged.
