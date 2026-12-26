# Observation provenance and comparison validity (v2)

Badgr's SQLite archive is an append-only schema-v1 envelope (`records` with `id`, `kind`, `at`, `schema`, JSON `payload`, and digest). The existing private-to-public converter verifies a scoped guarded lifecycle and reduces the original records to a public, checksum-bound aggregate. The public validator is a consistency check, not independent hardware attestation. General intelligence, direct Python coding, and engine observations have distinct validated registries. Existing scorecard and contribution files, hashes, SQLite layout, public Pages data and ranking UI are unchanged.

## Optional read-only report

From a checkout:

```sh
node public-leaderboard/provenance-report.mjs > provenance-review.json
```

This command reads only existing validated *public* registries and archived date metadata, and outputs a versioned report. It does not open a live private SQLite store, run benchmarks, alter an archive, publish anything, or launch network requests. `locally-measured` describes the original claimed measurement method (guarded Badgr execution on the reporting contributor's machine), not a claim that the current user's computer performed all contributed runs. `independentlyAttested:false` explicitly distinguishes schema/provenance consistency checks from new independent inspection of originating measurement hardware. A capability probe or reservation without measured cases is not a locally measured benchmark observation. Unavailable test dates are null.

The v2 report exposes every observation's source category, registry, model identity, protocol, measured/requested/missing counts, exact available metrics, comparison scope and machine-readable reasons. For validated legacy records it also projects the exact recorded revision/quantization, protocol and fixture digests, harness and version, engine version, hardware, context and requested generation/runtime/guard settings. Unreported source URLs, runtime builds, settings and measurement dates remain null; recorded dates are distinguished from declared dates and an engine observation timestamp is not called an independently verified test date. Closed-book and engine protocol records expose their existing typed evidence only. A publisher release URL is not a measurement-source URL and is not repurposed as one. The existing public performance aggregates are medians with unavailable raw metric-specific sample counts (null), not reconstructed distributions. Agent rates use exact measured case denominators; elapsed time is a sum and correct tasks/minute is a ratio of totals only when the denominator exists. Fixed cases, group criteria, and correlated benchmark repetitions are not independent random draws; descriptive results do not warrant an invented confidence interval. No pooled scores, standard deviations, confidence intervals or causal effects are synthesized from aggregates. Separate domain/professional/coverage rows keep expected/requested/measured coverage instead of relabeling an incomplete result. Zero observations and a missing metric remain distinct from a measured zero.

## External claims (separate, optional, private)

```sh
node public-leaderboard/provenance-report.mjs --claims /path/to/private-claims.json > private-review.json
```

The optional source file is a canonical two-space JSON object with a trailing newline, `schemaVersion:1` or `schemaVersion:2` and a bounded `claims` array. Version 1 accepts only v1 claims; version 2 accepts both exact v1 and v2 claims. Existing v1 digests are unchanged. The module exports `claimDigest` and `validateExternalClaim` for constructing exact records. Each claim contains only:

- `schemaVersion:1`, `claimId` (canonical SHA-256 computed over all other fields), `sourceCategory` (`official-developer`, `third-party`, `theoretical-estimate`, `user-submitted`),
- `referenceSha256` (commitment to the separately preserved evidence document/receipt), `modelArtifactSha256` (exact artifact or null),
- `metric`, `unit`, `value`, `samples`, `numerator`, `denominator` (see exact allowlist in source; unknowns null).

Version 2 additionally requires three explicit nullable fields (use null if unknown):

- `sourceUrl`: declared genuine public HTTPS source locator, under conservative syntax restrictions. No userinfo, port, query, fragment, alternate IP notation, percent encoding, private/reserved host, credential-looking path, directory traversal, personal cloud document link or URL-shortener. Only the original safe literal is retained; never followed. Syntax does not prove public accessibility or authorship. The operator must first verify that the source is intended for public access and contains no embedded private identifier or secret. Output is labeled `declared-public-unverified`.
- `measurementDate`: exact UTC calendar date `YYYY-MM-DD` or canonical UTC timestamp including milliseconds, or null. Never a guessed date from file creation/release. It is operator-declared, not the validated `recordedAt` field. Theoretical estimates cannot claim a measurement date or samples.
- `metadata`: null or an exact object with `modelRepository`, `modelRevision` (40/64 lowercase hex immutable revision or null), `quantization`, `protocol` (`name`, `version`, `digest`, `fixtureDigest`), `harness` (`name`, `version`), `engine` (`name`, `version`, `buildDigest`), `hardware` (`kind`, `platform`, `architecture`, `device`, `deviceMemoryBytes`, `systemMemoryBytes`), `contextTokens`, `settings` (`maxTokens`, `seed`, `repetitions`, `warmups`, `temperature`, `topP`, `topK`, `thinking`, `batchSize`, `microbatchSize`, `threads`, `parallel`, `cacheTypeK`, `cacheTypeV`, `flashAttention`, `optimization`). Each field is nullable and all nested objects have exact closed keys or null. No arbitrary settings/free-form logs; bounded typed values only. This records an assertion, not a verified effective configuration.

A claimed fraction with an actual denominator must have matching numerator, sample count and fraction. Theoretical estimates cannot assert measured counts. This is a private review format: it intentionally accepts no prose, secrets, local paths, raw logs or arbitrary fields. Only the explicit v2 public HTTPS source locator is accepted under the restrictions above. The operator must separately establish source authorship and permission to redistribute the referenced material; a declared official-developer or third-party category is not independently confirmed. External claims (even with all metadata supplied) are never promoted into measured contribution registries, model rankings, runtime decisions or existing results.json. There are no seeded claims, no fake observations, no automatic download, and no publication or DB migration. A user-submitted research claim may be reviewed privately but cannot become `locally-measured` by selecting that label; the local category is derived only from existing validated measurement schemas.

## Comparison

- A legacy contribution's original protocol `comparable` flag remains visible. A complete run with known recorded fields gets an informational match fingerprint over the protocol (including source commit), hardware, normalized runtime and guard settings. Model bytes and quantization are candidate variables. Missing runtime fields or incomplete protocol coverage are observational only. Even identical recorded legacy profiles lack complete effective execution and physical host proof; **not controlled**, not rank-eligible in this report. Informational grouping is not pooling or statistical comparison.
- Closed-book General and Python have separate protocols, explicit full case evidence, typed model identity, runtime/hardware/isolation and (for Python) exact judge. Their recorded-profile comparisons remain separate from Agentic and inference metrics.
- Engine comparisons defer to the existing controlled profile and per-metric contract (`engineMetricComparable`) and only when both exact original validated engine observations are supplied. Partial, best-achievable or unknown records are observational. Matching registry, profile, complete coverage, original measurement and the same available metric are necessary; no causal or independent attestation is inferred. No public cross-source comparison.

Baseline on source commit `ae691f98305b8021a44afca671443902cc8ae42b`: 147 public contributions / 181 legacy observations; no General, Python or engine registry records. 159 observations declared complete coverage, 124 existing protocol-comparable flags. All 181 have at least one omitted normalized runtime setting (threads is null for every contribution), so none gains a new controlled proof from this optional report. The legacy results.json remains byte-identical. Counts can increase in future releases; this baseline is not a preloaded value.

This report is an incremental data contract for later UI integrations; it is not enabled by the scheduler, not a new benchmark runner, not a new public ranking path. Source metadata and observations from external evidence are deliberately separated until independently reviewed.

### Public evidence explorer

The Pages build now derives `provenance-public.json` directly from the same
validated public archive inputs as `results.json`, including separate public
General, Python and engine registries when present. It never reads the private
external-claim sidecar. The additive dataset contains exact observation join
keys, source and archive-date status, measured/requested coverage, metric
availability and sample-count/statistic evidence, and comparison limitations;
it excludes metric values, raw cases, prompts, traces, hardware details,
settings and private records. An existing archive's contribution and artifact
date bytes are unchanged.

The Evidence & comparability section joins the projected metadata to the exact
existing public observation identity, displays a model/workload label without
showing digest strings, and filters records by source, coverage and text.
Missing/stale metadata disables only this section, preserving the existing
benchmark explorer. Complete coverage is not success or proof of controlled
comparability. Historical median sample counts stay unavailable rather than
being inferred from requested cases. An original comparable-protocol flag does
not establish complete effective-runtime or hardware proof. No source URL is
invented from the model card's release reference; private/external claims are not
published or ranked. This section provides no new score or pooled estimate.
