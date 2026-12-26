# Independent numerical engineering benchmark v1 (EN/FR)

This original narrow reference is distinct from General intelligence,
Agentic engineering/tool tasks and code generation. It measures direct
numerical answers on 12 fictional engineering concepts, independently in
English and French (24 requests; same physical scenarios in each language).
No real equipment, industrial plant, personal files or external sources are
used. It is an explicit manual attached-endpoint study, off by default, not
an autonomous launch or a physically attested model/engine measurement.

```json
{"baseUrl":"http://127.0.0.1:8080/v1","model":"your-loaded-model"}
```

```sh
badgr enhance engineering-numerical --config engineering.json --dry-run
badgr enhance engineering-numerical --config engineering.json --execute
```

Dry run validates the exact local endpoint configuration and prints the
immutable protocol digest and fixture counts, without inference or archive
writes. Execute is only for an already authorized attached local runtime;
no process/model is started or downloaded. The dedicated adapter requires a
canonical literal loopback IPv4/IPv6 `/v1` endpoint, no redirects or remote
URLs, fixed independent single-turn prompts, no requested tools, 192 output
tokens, zero temperature, seed 78123, a 30 s request deadline and a bounded
1 MiB response. Exact returned model alias and one terminal response envelope
are required. Requested controls and alias do not prove actual loaded weights,
closed-book isolation or effective runtime configuration. The frozen source
fixtures are deterministic reference exercises, not secret held-out questions.

## Unit and numerical grading

The 12 pairs cover Ohm current, DC power, RC time constant, energy/time,
thermal capacity, volumetric flow, pressure, frequency, efficiency, density,
speed, and volume balance. Each request tells the model the permitted
case-sensitive symbols and requires only `{"value": <number>, "unit": "<unit>"}`.
English/French prompts differ only in language, not physical settings. French
inputs may use decimal commas; output uses an actual JSON number with a
point, never a quoted number. The fixed response grammar rejects duplicate
keys, booleans, nonfinite/oversized values, prose and ambiguous formats.

Only exact per-case dimensional unit symbols from the closed conversion table
are accepted. Conversion to the fixture's SI base quantity is deterministic:
volumetric flow is distinct from volume, energy from power, etc. For example,
60 mA and 0.06 A represent the same current; neither 60 A nor 0.06 W does.
Numerical correctness requires the converted value within
`max(1e-12, |reference| × 0.001)` in the stated base units. Four significant
digits are requested where rounding is necessary. Unit-correct but
numerically incorrect cases remain diagnostically distinct. Arbitrary
compound unit expressions, locale coercion or guessed aliases are refused.

Each language reports its own requested, attempted, measured, unmeasured,
unattempted, infrastructure/timeout/cancellation counts, format/unit/numeric
correct counts, strict successes and observed strict fraction/Wilson interval.
The independent 0–100 strict engineering rating for that language is emitted
only after all 12 cases were measured. A completed wrong unit/value or
malformed model-format response is a measured failure; unavailable transport,
unknown/mismatched exact response alias, oversized response or cancellation
is unmeasured. Incomplete coverage yields a null rating, never a fabricated
zero. The two languages are not pooled or weighted into an overall quality
score; 12 cases per language is a small sample, not broad certification.

Private `engineering-numerical-trial-v1` and `engineering-numerical-run-v1`
plan records use the existing archive lock and exact write/readback, with
case/request/response digests, bounded parsed numeric/unit evidence, categorical
status and measured elapsed time. Raw model content, endpoint and credentials
are not persisted. Response digest is linkage evidence, not an independently
replayable raw response attestation. No archive qualification or automatic
public ranking is granted. Existing public data, model/runtime schemas,
General/Agentic ratings and scheduler are unchanged. Actual model data requires
future independently approved physical/guard/hardware evidence; current tests
use only harmless synthetic scripted loopback fixtures and independent formula
checks.
