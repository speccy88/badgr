# Experimental adaptive research-policy adviser

This optional module is separate from artifact ranking. It recommends **which
already authorized research lane** is worth exploring next, based on measured
synthetic benchmark feedback. It is not a dispatcher, installer, discovery
query generator, settings editor, or replacement for memory/watchdog controls.
The caller alone defines and validates lanes, rechecks limits, resolves their
meaning, and controls all dispatch operations.

## Feedback-only mode

No network request is needed to learn from measured outcomes. The deterministic
planner assigns each allowed lane a smoothed mean reward plus an
uncertainty/exploration bonus, with additional exploration for unsampled lanes.
Quality and correct-task throughput dominate the reward where measured;
generation speed alone receives at most a small reward. Observed resource
pressure and serious failures reduce priority. History is bounded to the last 96
matching synthetic outcomes; unmatched or nonsynthetic outcomes are ignored.
This is a conservative heuristic, not a statistically calibrated prediction.

A stationary synthetic simulation with three lanes (quality rates 0.42, 0.92,
0.66; identical speed and no failures) selected the high-quality lane 55 times,
medium four times and low once over 60 cycles. Its cumulative toy reward was
53.66 versus 25.20 for a fixed low-quality baseline. This is a unit-test fixture,
not a real-model quality ranking, an OpenAI-versus-baseline trial, or evidence
that the policy generalizes. Compare policies on matched actual workloads;
archive all attempts including failures, latency and resource costs.

## Optional API policy

Explicitly opt in to policy-level AI, independently of the existing API ranking.
The function makes at most one bounded request, using the shared Responses
client (see [AI-RESEARCH.md](AI-RESEARCH.md)). Its default model is
`gpt-6.3-astra` and can be replaced. Credentials use the same protected keyfile
mechanism. Callers must reserve from a persistent daily API-call budget before
invocation; do not run rank and policy on each cycle unless both were explicitly
enabled and budgeted. The deterministic planner remains useful as the normal
fallback and for comparing against AI recommendations. No additional API tool
calls, freeform explanations, or model IDs appear in the response.

Only public counts, limited resource fractions, categorical stages and matching
synthetic outcomes are sent. Lane IDs stay local: the service sees opaque tokens,
fixed action enums and numeric summaries. No machine identifiers, paths, prompts,
completions, credentials, commands, runtime flags or arbitrary strings are sent.
Every response is checked against the allowed lanes, duplicate tokens rejected,
and only an enumerated rationale accepted. If provider use fails the function
returns the deterministic feedback ordering.

## Integration

```js
import {planResearchPolicy} from './ai-policy.js';

const {actions, decision} = await planResearchPolicy({
  enabled: false,  // enable separately from the model ranker only by explicit policy
  model: 'gpt-6.3-astra',
  lanes: prevalidatedAllowedLanes,
  summary: {
    eligibleCount,
    discoveredCount,
    completedCount,
    freeDiskFraction,
    freeMemoryFraction,
    discoveryExhausted,
    observations: matchedSyntheticLaneHistory
  },
  signal
});
```

Each lane descriptor requires a unique local `id`, an `action` from
`diversification`, `near-capacity`, `quality-first`, `more-heldout`,
`resume-partial`, `alternate-quantization`, `alternate-engine`,
`alternate-context`, `expand-discovery`, and explicit true values for
`available`, `enabled`, `prevalidated`. Optional fields are
`eligibleCount`, `untriedCount`, `estimatedMemoryFraction`,
`estimatedDiskFraction`, and enumerated `engine`, `quantization`,
`configuration` categories. Define at most 12 admitted lanes; the returned
ranked actions contain only one to three known IDs and fixed labels.

Observations require a known `laneId`, explicit `synthetic:true`,
`matched:true`, and `status:'completed'|'failed'`. Caller must ensure
comparability (same workload/hardware scope, appropriate runtime/config comparison).
Completed numeric fields include `strictSuccessRate` (0–1),
`correctTasksPerMinute`, `generationTokensPerSecond`, `heldout`,
`durationMinutes`, `peakMemoryFraction`, `diskFraction`. Failed rows expose
only categorical `failure`: fit-rejected, watchdog-memory,
watchdog-temperature, download-limit, disk-limit, timeout, engine-incompatible,
invalid-artifact, benchmark-failed, cleanup-failed, duplicate, or unknown.
No raw error text is used.

Archive the decision privately, plus the validated lane actions and which
action was **actually** undertaken. Tag its measured outcome with the chosen
lane ID and comparison scope. Supply completed/failed histories on later
cycles. Stable lane definitions and scope are essential. Consider an opt-in
alternating trial of feedback-only versus policy AI, reporting cumulative
quality, correct-task throughput, time, admission failures, memory pressure,
discovery breadth, API usage and cost. Failed admission or cleanup always
entails the existing guard/backoff policy; AI cannot override it.

`expand-discovery` is merely a lane for already allowed, bounded discovery
budgets. Never interpret it as permission to increase user quotas.
`resume-partial` requires exact verified artifact prefix and prior admission.
`more-heldout` requires the existing controlled held-out benchmark workflow.
Alternate configs/engines must already be installed, capability-probed,
opted-in and fit-admitted. Revalidate all before dispatch. No lane should be
admitted solely because this module recommends it.

## Tests

```sh
node --test packages/badgr-local/tests/enhanced-node/ai-policy.node-test.js
```

Mock API tests cover input privacy, allowed categorical data, unknown and
duplicate token rejection, fallback, and disabled/no-lane/cancelled behavior.
Offline feedback tests and synthetic simulation check learning/exploration.
No API calls are made in the tests.

## Integrated automation experiment

The policy is **off by default**. Enable local feedback with no additional API calls:

```sh
badgr enhance automation-config --policy-mode feedback
```

Or explicitly allow a separate hosted policy request, in addition to any separately authorized catalog adviser and synthetic answer judge:

```sh
badgr enhance automation-config --policy-mode openai --policy-model gpt-6.3-astra --policy-daily-call-limit 24
```

A cap of zero explicitly removes the daily policy call limit. The private UTC-day reservation is saved before the one possible 20-second, 768-output-token policy request per actual automatic cycle. At the daily limit or upon API failure, deterministic feedback is used. Manual selection and dry-run previews never invoke it. Preferences are also available in the browser and terminal automation menus.

The first integrated experiment classifies each *already eligible* immutable, public, non-acquired candidate into a mutually exclusive lane using existing deterministic metadata and exact planned launch configuration: near-capacity, previously measured promising family, other family, native cache alternative, or native batch/flash alternative. Native alternatives must first have been produced by the existing verified capability and memory-fit planner. Only available lanes are offered. A returned recommendation changes only those candidates' ordering; previous ranking is preserved within each lane. Verified owned models and exact resumed partials retain absolute acquisition priority. The normal catalog query rotation, checksum verification, configuration enumeration, deduplication, memory and thermal watchdogs, and benchmark workloads are unchanged.

Actual dispatched attempts record the lane used. The next cycle uses up to 96 matched synthetic results with valid complete benchmark records and categorical failures, never raw failure messages or private paths. The comparison scope includes hardware/runtime version, workload, benchmark mode, seed and context. Native configuration differences are the experiment, not a reason to change the task scoring denominator. Scored synthetic judge text or claims are excluded from this feedback. Some previous exact-scope archives with retained selection and native configuration may provide warm-start evidence; if no matched records are available, uncertainty guides exploration.

The integration tests use fictional data: fixed capacity ranking prefers a larger candidate, then advisory policy can choose the alternate eligible lane, and the next cycle uses its recorded numeric result. A separate simulated feedback test changes choice from a low-quality to a high-quality lane while preserving all admitted object identities and ownership priority. Neither fixture is a physical-hardware speed or model-quality result. Actual comparative model selection efficacy must be evaluated using future matched hardware observations; no unsupported engine, context, download or configuration override has been introduced by this experiment.
