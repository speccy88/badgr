# Conservative host loading headroom for near-host-sized CUDA models

A fully GPU-resident inference configuration does not mean the loader avoids
temporary host memory. Model file mapping, tensor staging, runtime allocations,
and other host processes may coincide with swap-out activity. Global swap
counters cannot attribute the cause to one model or process.

Badgr already keeps an independent host reserve and monitors global swap-out
counters throughout owned loading and inference. This policy adds a narrow,
conservative *pre-acquisition and prelaunch* screening rule. It does not change
the requested physical memory ceiling, full-CUDA-residency requirement, GPU
reserve, watchdog, or process cleanup.

## Applicability and estimate

* Linux single dedicated NVIDIA card; selected CUDA runtime.
* Reported physical host RAM at most 16 GiB.
* GGUF weight file at least 65% of reported physical host RAM.

Other models, CPU, Metal/unified memory and higher-RAM systems are unaffected
by this additional policy. The conservative host loading budget is one whole
weight-file staging allowance, plus the existing independent host reserve,
explicit SSD lookup cache budget, and a loader margin. The margin defaults
to 512 MiB and can be increased to 4096 MiB using the CLI setting
--cuda-load-margin-mib or corresponding dashboard/TUI preference.
The minimum is not negotiable; no disabling or lowering the independent guards
is introduced. The 65% and 16 GiB thresholds are deliberately conservative
policy thresholds, not a fitted physical limit.

The one-file allowance is an intentionally cautious estimate. It does not
assert that mmap/file cache really occupies all bytes or that a model caused
swap. Fresh reported MemAvailable is capped at physical host total. If required
staging headroom is not available, defer the candidate before downloading or
attempting a managed runtime load. This is a temporary admission decision,
not a measured score or an unsupported architecture classification. The next
discovery uses fresh telemetry. A previously acquired artifact is retained
unless a separate explicitly authorized, verified cache policy applies.

## Stable-window and archive evidence

The same budget is independently enforced throughout the bounded prelaunch
stabilization window and final sample after native preflight confirmation.
Stable swap counters alone cannot satisfy this load-margin check. Once
a model is actually launched, the independent existing watchdog remains
authoritative: any existing breach still stops the owned child. No swap,
sysctl, cache drop, runtime flag or service changes are made.

The cycle records hostLoadingDeferrals for non-dispatched candidates; the
managed lifecycle records hostLoading and a prelaunch-host-loading-headroom
deferral with runtimeStarted=false, no measured reports and no watchdog
lifecycle when no child launched. Actual watchdog load failures retain their
original evidence and are not relabeled nonexecution. Timestamps, observed
memory values, required budget and explicit non-measured/non-causal labels
are retained in private records.

## Archive-backed cross-artifact loading risk

The existing matched hardware/runtime/configuration archive ranking is
extended only when two distinct exact immutable artifacts have confirmed
pre-residency global swap-out breaches with own process swap zero, owned-child
cleanup confirmed, and prior actual stable-window evidence. The record keeps
the exact archive references, prelaunch samples/headroom, load-time minimum
host available, process RSS/GPU process bytes and global swap delta. Deadlines
or changing counters without the correct guard evidence cannot establish
this risk association.

This is weak local association, not proof of cause or an admission override.
Only fresh unacquired candidates near the observed pressure file-size range
are demoted in ranking; already acquired progress and manual selection are
not suppressed. A prior guarded success at comparable or larger size prevents
that extra size demotion. The additional admission screen and its live
headroom requirement apply independently.

## Validation

Synthetic tests model physical-like 8 GiB hosts with a 6.2 GB file and
roughly 5.72 GB of available host memory: they confirm no new transfer or
owned load and no score. Additional tests cover higher-RAM/unified/CPU
unchanged, stable-window enforcement, changed available headroom,
configurable conservative margin and distinct exact archival evidence.
These are not real model benchmarks.
