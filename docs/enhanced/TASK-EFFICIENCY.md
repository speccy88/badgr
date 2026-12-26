# Measured task efficiency (private, descriptive)

Agent runs now archive `summary.taskEfficiency` (including per-mode summaries).
Existing archive recommendations derive the same additive object from their
already-eligible matched trial records; existing ranking/sorting and public
leaderboard bytes are unchanged. No historical records are rewritten. The
reusable `summarizeTaskEfficiency(trials, options)` reads existing mission trial
shapes, not runtime-smoke TPS records. It does not change the quality grader.

## Denominators

* Strict successful tasks are explicit completed strict passes only. Failed
  tasks, budget exhaustion, timeouts, model-protocol errors and actual
  infrastructure/cancelled attempts consume elapsed time in this descriptive
  operational metric; disabled/unsupported not-started rows do not.
  This operational success fraction is **not** the historical strict quality
  rate (which excludes infrastructure). Unknown outcomes prevent rates.
* Successful tasks/hour = 3600 × strict successes / total observed mission
  elapsed seconds. Mission time includes generation, tools, objective grading
  and cleanup within that mission. It excludes between-mission gaps, model
  loading/suite setup outside mission; it is not wall-clock campaign throughput.
* Successful tasks per million **generated** tokens = 1,000,000 × strict
  successes / total completion tokens, including unsuccessful attempts.
  Per million **processed** tokens instead divides by prompt + completion
  tokens, including repeated context across turns. These are different metrics.
* Successful tasks/kWh = 3,600,000 × strict successes / measured joules
  over the same entire mission boundaries. Current task archives have no
  complete native energy measurements, so this is null.

Each denominator must be available for every actual attempted task to expose
its ratio. Coverage, observed totals where sources are homogeneous, duration
distribution (median, p95 using the existing linear-quantile convention,
sample SD), and descriptive Wilson interval of operational pass fraction
are separate fields. Wilson is descriptive under finite-case sampling, not a
guarantee of performance on unrelated tasks. Unattempted requested cases are
never secretly zero-score trials. A partial report only describes observed
attempts; `allRequestedRecorded` checks count, not exact fixture completeness.
Comparisons still require existing exact matched fixture/hardware/harness
evidence. Never rank mixed protocols/operating conditions or extrapolate to
unmeasured tasks. No coefficients weight quality, duration or resources.

## Native token counts

Existing archived model-turn `trace[].usage.prompt_tokens` and
`completion_tokens` must be nonnegative safe integers and reconcile exactly
with the trial's native aggregate stats and all observed iterations. Optional
`total_tokens`, if present, must reconcile. Reasoning counts use actual native
`completion_tokens_details.reasoning_tokens` on **every** turn, bounded by
completion tokens. Reasoning is already included within completion tokens,
not added twice. The managed scheduled adapter now retains this native
counter when available. No token estimate from characters, requested budget,
reasoning text, tool-call strings, or throughput. Final answer and tool input/
output tokens are null because current adapters do not provide native
disaggregated counters. Missing counts and partial/corrupt counters never
turn into zero. Different adapters' counters are not pooled. The additive `tokens.observedModelTurns`
diagnostic separately exposes native subtotals from accepted model turns of
partially observed missions. Its exact trace roster, accepted counter count,
stats flags and input/output sums must reconcile, including when some turns
have no native usage. It reports expected/accounted/unaccounted turns and
reconciled/unreconciled missions, not a complete cost or success-per-token
ratio. Reported reasoning may be a strict subset of accepted turns; absent
reasoning is never estimated. A mixed adapter/model/protocol/framework scope
refuses all pooled subtotals. No counter reported means null, not zero.

## Future energy integration

The optional `verifiedEnergyByIndex` array is **not** a meter reader or
attestation verifier. Only an independently verified native measurement
collector should supply it. Array positions must match exact trial order;
each receipt requires `method: 'measured-task-energy-v1'`,
`boundary: 'entire-mission-elapsed-v1'`, `scope: 'whole-system'|'single-device'`,
`sourceSha256` of the independently verified raw receipt,
`meterScopeSha256` identifying the precise meter/boundary and
`trialSha256: stableHash(trial)`, and positive finite `joules`.
All trials must use the same scope and meter identity. Device-only energy
is not whole-system energy. The aggregator checks exact trial linkage and
scope but cannot validate physical metering or provenance; no existing
runtime/scheduler call supplies this optional field. Never derive joules
from TDP, estimated wattage, tokens/s, unrelated performance test energy,
or peak memory. No estimated energy or pricing is presented as measurement.

## Per-success cost vs successful-only time

`successfulOnlyDurationSeconds` describes elapsed time among actual strict
successful observations alone, with separate observed/expected success-time
coverage and mean, median, p95, SD. This is not the operational cost per win.
`perSuccessfulTask` instead divides total costs across **all** attempts by
strict successes: elapsed seconds, generated/processed/reasoning tokens, and
verified joules/kWh. Zero strict successes, unknown outcomes or incomplete
applicable cost coverage leaves the corresponding ratio null (not infinity
or zero). Each quantity keeps its own denominator semantics.

The archived `stats.iterations` counts started model-request iterations
(including failed requests); repeated identical tool calls are a separate
count. Neither establishes actual provider retries or task retries, so
`retries` stays null. Reasoning/final/tool-input/tool-output segment times
are null: whole-request timing cannot reliably be split.

`comparisonAdmission.rankEligible` is always false for this descriptive
aggregate. Even a complete requested-count receipt is not proof of matched
fixtures, guard, effective configuration or same measurement scope. A mixed
adapter/model/protocol/framework/version pool refuses aggregate costs and
rates rather than producing a pooled figure; coverage remains diagnostic.

## Public archive view (narrower denominator)

The public dashboard exposes a separate Task efficiency view using only the
archived agent summary's measured-case count, strict successes and positive
elapsedSeconds. The descriptive ratio is 3600 × strict successes / measured
task seconds, including measured failures. These legacy summaries cannot
recover excluded infrastructure attempt time, full lifecycle time, exact
generated/reasoning tokens or energy; this is not full operational cost per
success. No historical bytes change, no score/rank/estimate is introduced.
Only actual measured agent reports appear; runtime-only reports do not become
task outcomes. The filters preserve separate workload and coverage. Zero
strict successes with a real positive elapsed denominator yields zero; absent
measurements are not converted into zero.

## Failed responses and archived operational diagnostics

A malformed assistant envelope can still carry actual native usage. The mission
runner now preserves only bounded, self-consistent returned prompt/completion
counters (and optional valid reasoning count) plus observed request elapsed
time, while recording the protocol failure and retaining no malformed message,
tool argument, arbitrary usage field or provider response body. A request that
throws without usage still records its observed elapsed time, with token costs
unavailable. A returned response after cancellation/timeout may contribute its
actual bounded cost but cannot be graded as a success. Invalid counters,
missing component counts or unknown usage on any attempted turn prevent the corresponding
all-attempt token denominator; optional missing `total_tokens` is permitted when
both native component counts are valid and reconcile. No guessed tokens.

The private `badgr enhance recommend` report adds `operationalEfficiency`, a
separate non-ranked diagnostic for each exact archived run/workload. It checks
unique run and trial identities, recorded counts and outer artifact, model,
hardware and schedule scope; a scheduled run additionally requires its exact
linked lifecycle. A failed lifecycle with known child cleanup can show observed
mission-only costs without becoming an eligible ranking row. Unknown or missing
scope returns unavailable; selected and missing requested coverage are explicit
(where originally recorded). Infrastructure/cancelled attempts are distinct from
measured model failures and their observed cost is included, never assigned a
model-quality failure or guessed token count. No cross-run pooling, no energy
estimate and no change to the existing recommendation ranking admission. These
are source/fixture-tested changes, not new physical benchmarks.
