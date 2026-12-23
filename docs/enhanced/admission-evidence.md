# Owned acquisition admission evidence and cache-pressure review

This is a private local safety aid for automatic, single-device GGUF
benchmarking. It does not replace existing fit calculation, immutable
publisher SHA-256 verification, per-configuration deduplication, thermal checks,
resource stabilization, strict device residency or memory watchdog. A model
that fits an estimate may still fail or be deferred on actual hardware.

## What is recorded

A complete, exact canonical managed artifact with previously verified publisher
identity can have a separate pre-dispatch admission observation. This is not a
benchmark attempt, a failed model quality score, or proof that the hardware is
physically incapable of running it. The latest bounded state is indexed by
artifact SHA-256; the private archive records the exact workload scope,
revision, shape fingerprint, estimated required and usable bytes, classification,
and whether the gate was held. The implementation covers explicit standalone
draft-role incompatibility, pinned metadata conflicts or incomplete header,
explicit memory ceilings, and observed estimate/headroom rejection.
Ordinary unknown eligibility is not rewritten as a permanent failure.

No legacy measured, failed, interrupted or unknown-cleanup lifecycle is
reclassified as non-measured. The admission gate cannot reset that
attempt or retry a completed workload. Existing retry and configuration
selection rules remain authoritative.

## Re-admission hysteresis

For an exact owned item with an earlier recorded static blocker, the ordinary
admission gates must first be satisfied. Additionally:

* Require complete actual GGUF metadata (header or exact-owned header).
* A metadata conflict requires a materially changed shape fingerprint, not
  just a new source label. Other blockers require a material change in shape,
  runtime build, fit policy, cap, context or launch configuration, or at least
  128 MiB improvement in the observed available-minus-required estimate.
* Current headroom must exceed the larger of 128 MiB and 2% of estimated
  required memory. This is a conservative additional delay, not an allowance
  to exceed any configured ceiling.
* Require two independent committed cycle observations with the same material
  evidence, separated by at least the stabilization window (10 seconds minimum,
  maximum gap 48 hours). Preview, repeated observation in one cycle, and
  elapsed time alone cannot satisfy the gate. If conditions deteriorate,
  discard favorable observations.
* The runtime's immediate rechecks and passive stabilization window are
  still required after re-admission. A second sample at admission is not
  a claim of continuous physical stability between cycles.

A bounded ledger (1024 artifacts) records the latest state, not raw model data.
A write-ahead private state intent is recorded before the append-only admission
archive, then linked to that exact archive in the atomic private state file.
An interrupted intent recovers to blocked with no favorable observation. A
missing, malformed, or inconsistent linked archive is a conservative hold.
This is not a claim of recovery from arbitrary filesystem or SQLite data
loss; restore the private state and archive together from a consistent backup.

## Disk pressure

The cache-pressure report does not move, delete, reserve or download anything.
It uses independently observed free bytes minus the existing 2 GiB reserve and
remaining reserved partial-transfer space. It never adds hypothetical reclaim
bytes. Existing candidate discovery rotation and acquisition ordering continue;
ineligible owned items do not prevent another eligible candidate with sufficient
disk space from proceeding.

Default policy is default-retain. Existing exact owned models with known
static unmeasured rejection may be nominated for review of parking or a
separately authorized reacquisition policy if acquisition is blocked by disk
pressure. Any active, acquiring, completed, failed/unknown, best or staged
artifact remains protected. The report's permissionToRemove is always false.
Existing explicit benchmark retention rules remain separate and unchanged.
The separate explicitly opt-in owned cache pressure executor is described
below. The report itself never performs eviction. Parking to a different
filesystem is not implemented. Never move or remove imported models under
the owned-cache policy.

## Explicit optional pressure eviction

Use the CLI preference --owned-cache-policy evict-reacquirable, or its
confirmed dashboard/TUI equivalent. The default is retain. Enabling it
marks only **future newly downloaded, non-reused, Badgr-owned artifacts**
eligible for this policy; pre-existing models are not retroactively authorized.
This is separate from ordinary benchmark retention.

The executor runs only when a new untested acquisition passed non-disk gates
and actual disk pressure prevents it. It protects the existing and current
best, staged, running, pending, failed/unknown, near retry and imported
artifacts. Only proven terminal guarded completions, objectively
standalone-ineligible EAGLE3 draft architecture, or all-configurations
outside a verified explicit current static memory ceiling may be candidates.
A dynamic OOM, unknown header, timeout or low instantaneous free memory is not
proof of static ineligibility. No benchmark score is manufactured.

Before any unlink, it chooses a sufficient candidate set, validates all chosen
files against their immutable descriptor and exact complete actual GGUF header,
canonical private paths, regular single-link ownership, full SHA-256 using
a no-follow handle, stable inode/timestamps and allocated blocks. This release
fails closed on Windows until a secure native equivalent is independently
validated. It obtains both automation and scheduler locks. Before each unlink,
it records a private append-only intent and persists the ledger, rehashes and
checks the same native identity, then unlinks and syncs the parent directory.
It checks actual path absence and newly observed free bytes, archives a
disposition, and atomically marks the owned entry deleted. Results and
immutable model references remain. If space does not improve it stops; if
there is not enough verified capacity it never starts reclaim. The target
must retain the 2 GiB reserve, reserved partial-transfer bytes and an extra
128 MiB conservative margin before new acquisition.

A crash during the unlink transaction is not automatically retried: a pending
intent is converted to an uncertain disposition requiring review and no
future reclaim or reacquisition is authorized by it. A deleted draft is never
redownloaded as a standalone model; an exact static-cap eviction requires
materially changed complete fit evidence and margin before it can be reviewed
for reacquisition. Normal workload/configuration deduplication remains in
effect for completed benchmarks.

The filesystem safety model assumes the managed directory is private to the
operator. Both Badgr locks exclude concurrent Badgr lifecycle mutation; they
do not promise protection against a hostile external process with the same
OS identity. Unlink and SQLite/state writes are not a single cross-filesystem
transaction, so unknown interruption is deliberately retained as uncertain.

## Tests

Run npm run test:enhanced from the repository root. The admission tests use
synthetic GGUF headers and disposable private stores; they do not launch an LLM
or claim measured hardware results. Tests exercise exact-owned identity,
material evidence, independent sample timing, stale/malformed proof, crash
intent recovery, no duplicate benchmark dispatch, and non-mutating cache review.
