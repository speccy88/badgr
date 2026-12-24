# Untried native configurations after a verified no-child deferral

Balanced automatic research previously selected the first due configuration in
planner order. A baseline repeatedly deferred before runtime could therefore
be retried even when another validated configuration was untested. A
configuration-specific rotation cooldown could also block that first choice,
leaving other candidates waiting.

After the existing artifact-wide resource backoff expires, ordinary balanced
research now prefers an independently admitted, never-tried exact configuration
to a due retry whose linked immutable lifecycle proves an exact no-child
memory-stabilization deferral on the same workload, hardware, engine and
configuration. The preference is injected using the existing archive-backed
resource-rotation proof, not state failure text. The actual retry remains
eligible when these finite alternatives are exhausted. Older proof can inform
the ordering after the short rotation interval expires; it does not extend
the cooldown.

The artifact-wide backoff, config-specific cooldown, existing scope and fit
checks, watchdog, fresh host stabilization, transfer policy and exact ownership
requirements remain unchanged. No unsupported, completed, failed, previously
measured or unverified cell is classified as new. A bounded exact latest-lifecycle lookup must return explicit absence; an orphan archive without mutable attempt state, or an unavailable archive query, cannot establish that a cell is untried. Explicit manual/force calls,
exact partial resume and dedicated context/Taguchi studies keep their original
order. This does not change terminality, retention, acquisition authorization,
historical/coverage cadence or deletion authority. The private cycle records
the selected alternate and exact prior no-child receipt with
`configurationPreference`. It is scheduling evidence, not a benchmark score.

The change targets redundant retries under otherwise unchanged admission.
It does not assume different batch/cache settings will resolve transient
hardware pressure or imply any quality improvement. A bounded synthetic
regression demonstrates that an unrelated eligible model can still run during
the SHA-wide cooldown, a newly admitted alternate runs first after expiry, and
the original exact retry remains available once alternatives are exhausted,
with no duplicate download.
