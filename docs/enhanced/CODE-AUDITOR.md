# Independent Code Auditor v1

The Code Auditor is distinct from General intelligence (closed-book answers),
Agentic (tool-assisted task completion), and Python coding (generated code).
It is a focused synthetic JavaScript review benchmark, not a security
certification, production code review, or unrestricted patch execution system.

## Run

Use a separate existing local inference endpoint. No process is started,
weights downloaded, network resources/tools made available to the model, or
user source files opened. The command is explicit/manual only:

```json
{"baseUrl":"http://127.0.0.1:8080/v1","model":"your-loaded-model"}
```

```sh
badgr enhance code-auditor --config auditor.json --dry-run
badgr enhance code-auditor --config auditor.json --execute
```

Dry run validates the exact synthetic fixture roster and prints protocol digest
without creating benchmark scores. Execute acquires the existing private
archive lock, invokes only the explicit loopback OpenAI-compatible endpoint
using its dedicated canonical loopback /v1, no-remote/no-redirect adapter with 1 MiB pre-parse response cap and exact returned model alias, and writes private
`code-auditor-trial-v1` and `code-auditor-run-v1` plan records, not Agentic or
General/Python ratings. This is attached-endpoint evidence, **not a managed
launch or attested physical hardware/runtime guard**. It is unranked and
never enters existing model recommendations/public leaderboard automatically.
Use only an already authorized and safely configured local endpoint.
Per-case requests are independent, fixed seed and settings, 256 output-token
budget and 30s request deadline; no model-supplied executable code or tool
calls. The endpoint may not implement every requested control; no proof of loaded artifact or effective runtime, nor claim that
a requested temperature/seed or output budget was physically enforced.

## Fixtures and grading

21 original fixed synthetic fixtures: seven categories (logic, units, API
contract, exception handling, edge cases, algorithmic work/operation count,
and deterministic asynchronous completion); each has two single-defect
variants and one correct control. Defective fixtures fail at least one hidden
deterministic check, correct controls pass all; exactly one of the three
authored line replacements passes the hidden checks. Fixture integrity is
verified before the run. Performance measures deterministic comparison counts,
not wall-clock timings; concurrency measures a deterministic microtask
completion contract, not random timing races. Each prompt provides the
program's explicit contract, source with line numbers, and authored
replacement alternatives. It does not supply hidden checks or expected
defect location/category. The alternatives may provide contextual hints, so
this is deliberately an assisted authored-repair selection protocol, not
free-form repair generation or a general code understanding benchmark.

Response format: `{"findings":[[lineNumber,"category","repairId"]]}`. Correct
controls require an empty array. Exact line and category identify a true
positive, extra findings are false positives, and missed known defects are
false negatives; a wrong category/location incurs both FP and FN.
Duplicate/malformed/ambiguous/out-of-range responses and returned tool calls
are model noncompliance if an actual response was observed; strict case
failure, **not** an empty finding list. No execution of returned tool calls.
Only an existing immutable fixture repair ID can select a code-owned
replacement. The grader executes trusted fixed fixture/candidate snippets in
a fresh VM context, with no user/model-authored executable text. VM is not
relied upon as an arbitrary code isolation/security boundary.

* **Audit rating** (0–100): 100 × strict successful cases / 21, only after all
  21 responses were measured. Strict success requires complete correct
  findings and passing selected authored repair tests on defective cases,
  or no findings on a clean control. Not a General/Agentic/Python score.
* Precision, recall, F1, TP/FP/FN and correct-control counts are reported
  explicitly for parsed responses; full detection metrics require all 21
  measured and schema valid. Undefined ratios (no appropriate denominator)
  are null; malformed control responses never score as correct.
* Authored repair selection pass count/rate and eligible defective parsed
  count are separate. No claim of validating arbitrary generated patches.
* Infrastructure/transport failures, timeout without an observed response
  and cancellation, missing/mismatched response alias, malformed transport or oversized response are unmeasured, not zero-quality evidence. Coverage,
  observed strict-rate and fixture-category metrics are descriptive when
  partial. No partial rating or ranking. Run and per-category coverage use the
  entire requested fixture roster: unmeasured includes attempted unavailable
  outcomes (infrastructure, timeout, cancellation) AND unattempted cases.
  Clean-control outcomes separately count observed correct empty findings,
  false positives, and invalid response formats; their measured-only rate
  includes malformed measured controls as failures. A complete-control rate
  requires all requested controls measured, otherwise null. These are not
  population specificity estimates, and parsed-only detection denominators
  remain explicit. Historical archives have no retroactively invented fields.
* Measured elapsed seconds describe actual case request + grading, not
  time spent loading the already-running model. Native prompt/generated/
  explicit reasoning token counts are only reported where provided with
  complete valid accounting; missing counts remain null. No token count
  estimated from text and no energy or accelerator claim.

Tests exercise the actual CLI with a scripted local fixture endpoint.
Those results verify scoring/transport/archive behavior only and are
not evidence of any real model's performance. No new public data.
