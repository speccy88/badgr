# Operational headroom for unattended downloads

Badgr's fixed hard managed-filesystem reserve remains 2 GiB. Exact remaining
bytes of protected partial downloads retain their existing reservation policy.
The earlier 16 MiB (or state-size-adjusted) write-headroom check before runtime
is a separate safeguard; it cannot predict archive, logs or other applications'
future disk use.

An unattended automatic cycle adds 200 MiB of projected operational space to
the existing acquisition reserve before any transfer. It subtracts the exact
remaining bytes of the candidate (not its already present verified prefix) and
the existing protected claims from current available filesystem bytes. A
candidate that fits the hard reserve but leaves less than 200 MiB unreserved
is deferred, not scored or permanently excluded. This intentionally reduces
the number of eligible downloads under storage pressure and does not change
memory, compatibility or benchmark admission.

Catalog ranking and all unattended re-previews apply this check. Immediately
before ordinary network I/O the current free bytes and resumable prefix are
rechecked after writing the exact acquisition attempt; if denied, restore the
previous attempt rather than inventing a new incomplete transfer. The actual
downloader also receives the increased minimum-free-space value. Explicitly
opted-in historical reacquisition uses the same extra threshold and its
independent absence proof and immutable transfer contract. The existing
fail-closed historical journal remains authoritative after an intent has been
published; a failed exact post-intent check can still require reconciliation.

This is **not** a new disk floor, nor deletion authority. An extra-margin-only
denial does not trigger managed cache reclaim. Existing opt-in hard-reserve
reclaim, ownership, coverage-hold and cleanup guards remain unchanged. Exact
verified owned artifacts and installed local models need no transfer allowance;
ordinary safe local benchmarking can continue with current sufficient write
headroom. The explicit manual/force pathway retains its prior acquisition
policy; a manual preview may therefore show a model that unattended transfer
will defer. Existing 2 GiB low-space rules and no-work cadence remain unchanged.

A cycle with only projected-margin-denied candidates and no work can defer
until at least 30 minutes (or the configured longer discovery interval), even
when current free space is more than 256 MiB above the hard floor. A bounded
receipt records current free bytes, hard reserve, extra allowance, maximum
projected unreserved bytes among denied candidates, no runtime start and no
measurement. The next scheduled cycle rechecks current space and catalog;
there is no permanent blacklist. No guarantee is made that external writers
cannot consume the extra margin; fresh prelaunch and downloader checks still
apply.
