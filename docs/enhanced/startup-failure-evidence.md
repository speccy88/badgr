# Private native startup diagnostics and exact bounded cooldown

A managed server that exits before readiness is not a model-quality result.
Prior archived runs may contain only a generic load failure and null engine
evidence; this change does not reinterpret those rows or publish them. A new
managed server startup failure can retain a separate fixed structured
`startupFailure` field in its original immutable scheduled lifecycle:

- Pre-readiness status: actual child exit code (bounded integer or null),
  code-owned signal and spawn-error enumerations (or null), readiness false,
  bounded elapsed time, capture completeness and stderr byte count. No child
  PID, command line, paths, credentials, prompts, output text or log hashes.
- Engine family and a strictly validated numeric prelaunch llama.cpp version
  with optional Git short/full hex commit. Unknown versions remain null.
  This is a version probe, not independently mapped native executable/library
  attestation, and never substitutes for actual load evidence.
- Categorical diagnostic evidence from bounded pre-readiness stderr only.
  Code-owned fatal line prefixes recognize an explicit
  `llama_model_load: error loading model: ... unknown model architecture: ...`
  message, distinct from chat-template parser errors, GGUF parser rejection,
  dynamic library/symbol errors, buffer allocation failures, generic model
  load errors, timeout/cancellation/guard or unclassified/ambiguous capture.
  The variable architecture name, parser text, path, symbol, or model metadata
  is deliberately not retained. A warning or substring is insufficient.
  A signal and specific reported diagnostic can coexist; mixed/truncated logs
  cannot justify a deterministic conclusion. Capturing a loader-reported
  architecture rejection does not prove a model universally unsupported.
- The scheduled layer binds the already fully verified immutable artifact
  SHA256, runtime kind, exact effective launch-configuration digest and
  whether the safe probed engine version agrees with current hardware
  inventory. It does not populate success-only `engineEvidence`. No score,
  no runtime-residency claim, no public leaderboard observation.

## Conservative failure cooldown

Ordinary legacy retry handling and research's per-configuration/version scope
are preserved. A new optional 12-hour cooldown is permitted only after two
distinct current archive lifecycle rows within 24h have *exactly* the same
artifact SHA256, runtime, known engine version, launch-configuration digest,
native diagnostic rule and non-zero exit code. Both must be scoreless,
managed pre-readiness failures, no guard breach or requested kill, actual
owned process sampled, zero swap/pageout delta, confirmed cleanup, complete
bounded stderr capture, and explicit code-owned deterministic diagnostic.
Only architecture rejection, exact chat-template parser or exact GGUF parser
diagnostics can be candidates; unknown, ambiguous, signal, spawn, library/ABI,
allocation, general model load, timeout and cancellation do not qualify.
No valid evidence from prior generic historical failures can satisfy this.
The newest immutable lifecycle is revalidated and the full current config
digest must match before using any cached cooldown hint. Distinct configurations,
new engine versions, different artifacts, and other normal automatic
candidates remain eligible under prior policy. SSD-optimized and manual
attempts do not receive this new automatic cooldown. Existing research
may already skip an exact failed config under its prior policy, independent
of the new cooldown. The cooldown does not claim universal incompatibility,
set an artifact-wide quarantine, score, delete, release retention, or alter
historical ownership. Explicit manual operation remains subject to existing
guards and normal retry rules.

The parser is bounded to 512 KiB stderr / 8 KiB per line and does not archive
a log snippet or log hash. Native stdout remains excluded from classification;
raw temporary runtime log handling used for existing residency checks is
unchanged. The command output itself is not independently authenticated and
could theoretically be imitated by crafted model metadata; this is why
fatal prefixes, full owned lifecycle and repeated exact-scope proof are
required, and why no permanent model-global inference is made.

Verified source tests use an actual isolated synthetic child to exercise
stderr fragmentation, process exit and cleanup; a synthetic scheduled
workflow persists the exact scoreless lifecycle and no performance records.
Other fixtures exercise false positives, mixed/truncated output, unsafe
field projection, signals, resource/model classification and exact cooldown
eligibility. No actual user-model failure was reconstructed or reclassified.
