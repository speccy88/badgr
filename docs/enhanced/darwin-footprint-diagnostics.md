# Darwin native footprint diagnostic evidence

Badgr's existing independent Mac guard samples the owned process using
`proc_pid_rusage(RUSAGE_INFO_V4)`, not RSS or a guessed estimate. The
physical footprint and lifetime high-water fields are described by
[Apple XNU's resource.h](https://github.com/apple-oss-distributions/xnu/blob/main/bsd/sys/resource.h)
and the
[libproc interface](https://github.com/apple-oss-distributions/xnu/blob/main/libsyscall/wrappers/libproc/libproc.h).
The API can also report a zombie process; a nonzero kernel exit time is
not accepted as live-process telemetry.

Previously Python ctypes exceptions from that API reached Node as an
ordinary nonzero helper exit and were often categorized as unavailable.
The native helper now emits a closed JSON success/failure envelope.
Only an exact success with positive physical footprint, valid integer
lifetime high-water at least as large as current footprint, and no
reported process exit may be counted. Known permission, missing process,
unsupported API, invalid data, exited process and unavailable states
remain distinct fixed categories. Subprocess timeout and cancellation
remain separately classified by the existing bounded sampler. An invalid
or unknown envelope is invalid telemetry. The failure record includes only
the categorical original owned-child state at the sample failure; it
does not expose PID, native errno, command line, raw stderr, paths or
other private data.

This is diagnostic hardening, not a recovery rule. The existing 900 ms
per-source deadline, 1400 ms overall default deadline, 200 ms interval,
8 GiB configurable memory policy, reserve, swap/pageout and pressure
requirements, exact child ownership and cleanup remain unchanged. A
failed native probe does not use RSS, stale memory samples, retry the
probe to keep inference going, or authorize a score. An actual prior
failure cannot be attributed more precisely by retroactively applying
these categories.

The portable deterministic tests cover every closed failure class,
malformed and invalid counters, no raw diagnostic leakage, no retry,
and fail-closed owned-child termination. The macOS-only hosted SDK
fixture compiles a tiny local C child, touches 2 MiB of ordinary private
memory, compares the SDK structure size and field offsets against the
actual production ctypes definition, and obtains two valid current/peak
samples from that same still-owned child. The process then exits and is
cleaned. This validates the installed hosted OS/SDK ABI and accounting
path only, not model loading, GPU/Metal execution, physical user-machine
stability, or an engine benchmark. No weights, external service,
privileged operation, or other process is used.
