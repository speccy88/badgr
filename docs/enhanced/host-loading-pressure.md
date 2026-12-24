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

## Adaptive recent-contention caution

A smaller file can also coincide with global swap movement before full GPU
residency. A separate **24-hour** caution may strengthen the existing screen
only when two distinct exact immutable artifacts in the same local
hardware/runtime binary/version, fit policy, memory ceiling and benchmark
scope have matching archive-backed facts:

* Actual stable prelaunch interval with unchanged swap counters.
* Confirmed global swap-out movement during owned loading before full GPU
  residency, own process swap zero, no benchmark reports.
* Owned child termination and cleanup confirmed.

The two latest distinct validated archives provide a bounded expiration time
(the older timestamp plus 24 hours). Old records remain in history and weak
ranking; the time-bounded adaptive gate does not persist as a permanent
blacklist. Exact references, configuration scopes, archive identity, runtime,
hardware profile, engine/version, fit limits, current workload/context and
timestamps are independently revalidated before managed launch. Mismatched,
missing or expired evidence reverts to the existing 65% rule, never to a looser
rule.

This risk temporarily lowers the weight-file size threshold from 65% to 50%
of physical host RAM on the same <=16 GiB Linux single-discrete CUDA class.
The conservative file-staging formula and configurable 512–4096 MiB margin
are unchanged. A screened model remains admissible only if fresh host
availability clears that budget and every other guard. The prelaunch counter
and loading-headroom stability window becomes at least 30 seconds, without
exceeding the configured maximum wait/job budget. Insufficient time produces
a no-child deferral, not a shortened window. If final native confirmation
raises either the headroom floor or the minimum stable interval, restart the
complete stable window under the stronger condition.

The archive labels global swap movement as **unattributed**: own process swap
zero does not prove another process is responsible, and early RSS/GPU usage
does not prove the model caused global swap. No additional process identification
or host modification is made. Existing watchdog evidence stays immutable and
every existing global swap breach still stops loading.

Cycle summaries report the number and examples of currently eligible
alternatives, the loading deferrals, risk expiry, and retry condition (fresh
headroom and stable counters). A 4.373 GB model with an 8 GiB host, 5.94 GB
available, 1 GiB host reserve and 512 MiB staging margin has an estimated
5.984 GB required staging budget, and can therefore be temporarily held while
the caution is valid; this is not a measured physical impossibility. Smaller
eligible candidates continue normally.

## Bounded resource-deferral rotation

An acquired artifact must not monopolize scheduled discovery simply because its ordinary retry time equals the next interval. Only an independently verified completed-false, no-child memory-stabilization deferral (empty report IDs, no memory watchdog report or measured score) is eligible for this policy. The archived lifecycle must match pinned SHA, exact attempt/configuration identity, workload scope, stable host/engine profile, current fit and memory ceiling. For conservative CUDA staging it must also match cache-off, host reserve and loading margin. Incomplete or mismatched evidence does not activate this policy.

For a matching archived deferral, the cooldown is max(30 minutes, 1.5 scheduling intervals), capped at 48 hours; a subsequent rotation preference lasts max(30 minutes, one scheduling interval), with total lifetime capped at 72 hours. During cooldown the exact retained configuration is not admitted. Once due, it remains selectable but ranks behind independently qualified alternatives until the bounded rotation window expires. A lone due eligible candidate can proceed. Existing deterministic/host-load/AI ordering persists among alternatives. Newly verified evidence is persisted with the attempt and cycle; prior archived evidence can be recomputed after restart. No resource denial counts as a model score, no watchdog or fit admission is weakened, and no artifact is deleted, redownloaded, or force-launched by rotation. The normal disk reserve and retention policy remain authoritative. If no independently safe alternative exists, the scheduler may legitimately defer.
