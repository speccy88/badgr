# Domain measurement policy

By default `domainStudyPolicy=promoted` preserves the historical quick promotion gate. The new explicit `all-completed` policy measures dedicated balanced domain cases after every fully measured safe quick run, even when all four quick outcomes are model failures. A measured model timeout/protocol failure is not an infrastructure error. Cancelled, disabled, incomplete or infrastructure-failed quick workloads and watchdog failures remain ineligible.

Example:

```sh
badgr-local enhance automation-config --domain-study true --domain-study-policy all-completed --domain-tier screen --domain-cases 9 --domain-minutes 10 --domain-resume false --max-job-minutes 15
```

Set `domain-resume true` only when exact immutable publisher revision, loaded engine, verified sandbox and source provenance are available. The scheduler never falls back to an ordinary dedicated scorecard when exact resume is requested but unavailable. Explicit `false` requests the independent one-shot suite. Neither mode fabricates historical scores or reruns previously completed baseline identities.

Under all-completed, the domain stage has priority over optional expensive heldout or AI-judge stages; it reserves cleanup time and at least 30 seconds or the configured individual task timeout (whichever is longer) per case, plus an exact-proof reserve for resume. The selected cap may drop to a smaller complete round-robin wave (9/18/27 standard or 8/16/24 professional) to fit the deadline, never above the configured cap. If no balanced wave fits, the archive records `insufficient-balanced-time-budget`. Actual measured denominator and missing cases remain explicit. A nine-case screen measures one task per domain; it is not a complete 27-case scorecard.

Retained-only resume may continue a low-scoring fully measured quick cohort under all-completed without a heldout gate, but still requires exact existing finalized cohort, ownership, cleanup, source, hardware, engine and retention proof. It never triggers a download or replays baseline tasks. Existing public metric schema and ranking scope identity are unchanged; the additional dedicated scorecard retains its own fingerprint and required proof.
