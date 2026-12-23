# Domain quality screen (v1)

Badgr's ordinary Quick and Standard suites are unchanged. Their global success and speed remain separately comparable. Quick is four cases, and a capped Standard held-out run is an ordered prefix of remaining cases; these are not broad tests of domain knowledge. Known matching legacy records can expose partial math, Python and simple energy-calculation observations, but never a complete domain score. Generic knowledge is not silently recategorized as science; missing fields and unmatched fixture versions are never guessed.

The separately enabled **domain-scorecard-v1** is a small, original, synthetic screen: 27 distinct tasks, three independent task families per domain, fixed seed 2718 and round-robin order. It is reproducible but neither a comprehensive test of proficiency nor a contamination-proof public dataset. A 9- or 18-case cap samples one or two per domain and is explicitly partial.

| Domain | Three families |
|---|---|
| Python coding | new aggregation function; interval algorithm; CSV parser repair |
| General programming | algorithm trace; state machine; SQL implementation against independent inputs |
| Terminal | filter a log; byte-order sort/deduplicate; move a file |
| Mathematics | exact fractions; probability; linear equations |
| Science | mass balance; Mendelian genetics; wave speed |
| Web | offline route lookup; URL form encoding; HTML form semantic contract |
| Engineering | hypothetical energy, heat and volume calculations (not real operating instructions) |
| Functional design | layout contract; contrast arithmetic; responsive grid dimensions |
| Office | meeting scheduling around conflicts; deadline/dependency-based task order; mock email field extraction |

Python, SQL and HTML artifact checks are separate from the model. Terminal and office cases check actual workspace file state and required successful tool calls, including preserved input. The web tasks do not browse the internet; office tasks do not connect to a real calendar, account or email service. Agent missions require the existing verified, rootless, networkless, resource-limited sandbox. Direct missions do not need it. A missing sandbox means agent cases are **disabled/unmeasured**, never host execution.

## Enable

In the local dashboard, set Domain quality scorecard to After strong quick results, select the 9, 18 or 27 case cap, and set the minutes cap. Equivalent CLI automation settings flags:
```
--domain-study true --domain-cases 27 --domain-minutes 30
```
A scheduled workflow profile can set `domainStudy: { enabled: true, maxCases: 27, maxDurationMs: 1800000 }`.
Default off; agent benchmark mode required. Separate from held-out and Taguchi research. A strong Quick pass must satisfy the existing configurable promotion thresholds; optional held-out runs complete first. The scheduler requires an estimated 30 seconds per requested case plus a cleanup reserve, uses the earlier of domain duration and actual remaining guarded job/cycle budget, and never extends its deadline. Model answers can take longer: actual partial results are retained and not ranked. The supplemental scorecard uses at least 768 maximum output tokens to leave room for code. Its effective task budgets and seed are archived separately. Existing attempts are not automatically re-run just because this preference changes. Optional scorecard failure does not rewrite a valid baseline result; memory, residency, cancel and cleanup guards remain authoritative.

## Evidence and ranking

Every row has expected (=3 full dedicated universe), requested (0–3), measured, strict successes, sum of elapsed seconds, strict success rate and correct tasks/minute = 60 × strict successes / sum of seconds. Genuine model failure, protocol failure, budget exhaustion and timeout remain in the measured denominator; infrastructure failure, cancellation and disabled tasks do not. No observed tasks means null metrics, not a zero. Partial rows must not enter rankings even if their measured subset succeeds 100%.

The dedicated row fingerprint is non-null only when all three cases were measured; it includes the exact prompts, expected validators, fixture data, seed, effective budgets, framework/version, adapter and sandbox evidence. Compare only like fingerprints and adequately documented hardware/configuration; a scorecard's top-level planned fingerprint alone is insufficient. Legacy-partial rows require the exact original version, ID, fixture hash, seed, budget and status; never rank them as the dedicated suite. Tests use protocol fixtures/mocks and are not physical model results. Public consumers need no task transcripts to show the counts.

Functional design is an objective specification check, not a measure of artistic quality. The optional existing supplemental AI judge can assess the separately named `quality-design-rationale` fixture (explicit model such as Astra, synthetic-only opt-in); it evaluates **textual** hierarchy, coherent visual intent, accessibility reasoning and honesty. It is a qualitative blind rubric and does not prove rendered visual quality. Keep that output and protocol/usage separately labeled and never blend it into objective design scores. No hosted API calls are needed for the domain screen.
