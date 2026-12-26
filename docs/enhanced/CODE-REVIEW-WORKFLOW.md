# Paired authored-repair workflow experiment

Run `badgr enhance code-review-workflow --config FILE --dry-run` to inspect the fixed study. Configuration:

```json
{"generator":{"model":"local-generator","baseUrl":"http://127.0.0.1:8080/v1"},"auditor":{"model":"local-auditor","baseUrl":"http://127.0.0.1:8081/v1"}}
```

Explicit `--execute` contacts already attached local endpoints; it never starts models, installs software or runs generated code. Only canonical loopback endpoints, no credentials, proxies, redirects or tools. Distinct aliases do **not** establish distinct weights or native engine/hardware. The fixed original Code Auditor subset covers seven categories and clean controls. Grading executes only code-owned authored repair alternatives, not arbitrary proposed repairs or generated source.

Both arms use three requests (initial generator, either self-review or independent-alias review, generator correction) with the same requested per-stage token cap/seed/timeout and alternating order. The one-pass initial outcomes/cost are separately reported and are **not** an equal-budget baseline. Requests are capped at 42 and stop at the eight-minute overall deadline; actual used budget and all attempted failure durations are recorded. Only strict typed findings are shared, not free-form output or grader feedback. Actual usage counters are recorded when valid; missing totals remain null and observed subtotals expose coverage. Native counts across different roles may use different tokenizers and are not a common-tokenizer throughput measurement. No energy or physical measurements are inferred.

Private plan archive receipts link reservation, pre-request intent, typed terminal stage, arm and run in order by digest. Each write gets readback before any further request. Interrupted intent remains unresolved evidence; there is no auto replay or automatic scheduler integration. Existing home/schedule locks prevent simultaneous managed jobs from this same home; attached servers may have other clients outside those locks. Only all 14 completed arms admit a descriptive paired comparison. Failed or incomplete execution has null comparison; model format failures are measured separately from transport/infrastructure failures. No public rating or rank. Tests are scripted transport fixtures, not physical model results.

### Observed workflow efficiency (descriptive only)

Monotonic wall time includes intent/stage/arm ledger writes and orchestration,
not just model request and grading. The final run receipt records the observed
span after fixture integrity checking and through the last durable arm receipt;
it necessarily excludes its own terminal append. Individual arm wall spans
include that arm's durable receipt and are summed separately by strategy;
remaining run-level overhead includes reservation and between-arm work. The
existing `cost.elapsedSeconds` remains request-and-grading time only. No model
loading, other server clients, native hardware energy, or cold/warm cache
comparability is established by this attached-alias experiment.

Each arm now reports successful cases per observed wall-clock hour, plus wall
time and actual native prompt/generated/processed/reasoning tokens per successful
case. All attempted requests, including strict model failures, are included in
cost totals; unknown counter totals stay null (even when an observed subtotal
exists), and no observed counters means unavailable, not zero tokens. Rates
require every case in both arms measured and complete; zero successes gives
zero success/hour but undefined cost per success. Interrupted/partial runs keep
observed costs and coverage without these rates. Each arm is still unranked;
there is no cross-tokenizer, hardware or public leaderboard admission.

The final run receipt also persists ordered `armTimingObservations`: one row per
actually appended case/arm receipt, linked by `armDigest`, with case/arm identity,
actual complete status, wall seconds, request-and-grading seconds and measured
orchestration seconds. These reconstruct the per-arm timing totals without
changing preceding stage/arm receipts or claiming timing for unentered arms.
The measured wall interval ends after that arm's durable receipt; the terminal
run receipt's own append cannot be included. Partial rows are descriptive and
cannot qualify a complete paired comparison or ranking.
