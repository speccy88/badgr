# Low managed-disk no-work cadence

Unattended, due automatic download-capable cycles check the managed filesystem's
actual available bytes. The existing 2 GiB acquisition reserve is unchanged.
Within 256 MiB above it, discovery rescans local roots and re-evaluates cached
public immutable descriptors using current hardware, fit, ownership, partial
reservation and admission evidence. Cached public metadata is explicitly marked
as reused, not fresh Hub discovery. A missing cached catalog is reported as such;
no remote candidate failure is invented. A user-specified search query may only
reuse a matching-query archive. The last full archive is not replaced by the
bounded single exact dispatch-descriptor record, linked to the actual selected
result/attempt before acquisition or runtime. Rescans after retention/reclaim
refresh local roots again rather than using stale local entries.

When there is no eligible compatible candidate, no acquisition/runtime was
started, and current categorical evidence establishes disk-reserve denial,
the next due time is at least 30 minutes (or the configured longer interval).
Compact no-work receipts preserve current disk bytes, reserve, candidate count,
catalog link, cadence and existing archive history. An absent cache similarly
defers remote rediscovery while storage remains low, not claiming a measured
failure. Existing retention, reconciliation, historical and guarded local/owned
launch logic remains in effect. Disk is freshly checked on the next due cycle;
above the low-margin threshold normal discovery returns automatically. No model
is permanently blacklisted or selected based on this cadence guard.

The critical-headroom guard avoids beginning an unattended cycle that cannot
safely publish metadata: less than the larger of 16 MiB and twice the existing
state size plus 4 MiB above reserve causes an explicit unarchived deferral.
The foreground watcher holds that delay in memory; it makes no new DB records
or state changes for this critical deferral. A new process rechecks the disk
rather than assuming recovery. This is conservative scheduling headroom, not a
filesystem allocation guarantee; all real acquisitions independently recheck
actual disk reserve and verified remaining transfer bytes. Explicit manual or
forced runs retain their existing cadence and acquisition rules; force is not
permission to bypass acquisition or memory guards.

Status polls no longer load 30 prior detailed archived cycles just to determine
whether work is due. Normal status queries still expose the archive history.

The unattended dispatch boundary rechecks fresh filesystem headroom even when
discovery began above the low-disk threshold; a successful checksum-verified
transfer does not prove space remains for benchmark archives. An acquired file
is retained and the unstarted dispatch records a categorical deferral instead
of a score. Historical transfer, retained coverage/practical work and staged
cells also recheck before invoking the guarded runtime. Existing ownership,
cleanup, acquisition reserve and watchdog policies are unchanged. This bounded
headroom check is not a filesystem reservation.

If a transfer was already independently verified and published in the ownership
ledger, a subsequent prelaunch disk deferral explicitly clears the stale
acquisition/pending-partial fields and records a categorical resource-deferred
scheduler attempt (no measured result, no runtime, no cleanup claim). The
immutable owned file is retained for fresh verification and a normal retry
after the bounded backoff. It is not mislabeled as an interrupted download.
