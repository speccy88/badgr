# Guarded, already-owned engine research (v1)

This is an **explicit local, Linux-only** research lane for the existing managed
llama.cpp CPU/CUDA adapter, not a new command launcher. Mac Apple Silicon remains
a read-only candidate/volume review; Windows is not a live native lane. The
ordinary automation, memory guard, public scores and historical archive formats
are unchanged.

## Local operator workflow

An operator can inspect the new journal and current candidate without loading
models:

```sh
badgr enhance engine-research-status
badgr enhance engine-research-review
```

The executable must already be installed and explicitly configured as an
absolute trusted binary path in existing automation preferences. The existing
private state must be idle, enabled for inference-only, safe-fit, SSD optimization
off, with an exact publisher-pinned **already-owned** single-file GGUF. No model
acquisition, installation or remote endpoint is authorized. On a supported
host, explicitly authorize a bounded source and binary identity once:

```sh
badgr enhance engine-research-authorize --backend cuda --sha256 FULL_EXECUTABLE_SHA256 \
  --cutoff-at YYYY-MM-DDTHH:MM:SSZ --authorize
```

The literal placeholders are not executable values. Use the actual trusted
local executable SHA-256 and the intended UTC cutoff, at most 48 hours away.
This command hashes the configured local executable, checks the current clean
Git closure and private state, acquires both existing locks, and appends two
linked immutable policy receipts. It **does not run** the binary or a model.
Existing settings remain unchanged; the default configured memory ceiling is
8 GiB, or the operator's independently validated configured value. The original
reserve floors (2 GiB host RAM, 768 MiB device RAM, 2 GiB disk) are not lowered.

With that separate durable authorization present, a local operator or a
user-managed foreground/cron/agent can invoke one bounded candidate at a time:

```sh
badgr enhance engine-research-run --dry-run
badgr enhance engine-research-run --execute
```

No caller JSON, model path, model ID, endpoint, shell argument, callback,
capability result or fabricated ticket is accepted by this live entrypoint.
The code reconstructs the selection from exact local immutable catalog,
owned-file, runtime, hardware, preference, source and authorization evidence.
The existing scheduler is the sole executor. Identical already settled
artifact/configuration/engine/source/hardware/workload scopes are excluded.
An ordinary already tested model is not retroactively relabelled as a new
engine measurement. Different exact independently eligible candidates may
be considered on subsequent invocations within the authorization. The
command does not install a persistent schedule.

Stop the foreground command with Ctrl+C; the existing owned-process cleanup
and guard behavior applies. At an idle boundary revoke future v1 execution:

```sh
badgr enhance engine-research-revoke --authorize
```

Revocation is append-only, preserves the authorization and history, and
does not stop or remove unrelated work. This v1 authorization is deliberately
single per private archive; a changed source/binary, expiry, revocation, or
ambiguous authorization requires a future explicit versioned renewal flow
rather than silently rewriting old evidence.

## Reservation and restart semantics

The outer automation lock and the existing inner schedule lock are required
under the same local process. A private opaque in-process ticket binds the
exact reconstructed selection and live locks. Under the inner lock, before
any guard/executor action, a deterministic versioned reservation is
durably appended and read back. The existing schedule state reserves the
job before the guard. The typed path accepts only the original production
preflight, thermal, stabilization, watchdog, runtime and performance
callbacks with unchanged 200 ms / 1400 ms telemetry deadlines. No
configuration field can create an execution ticket.

The original scheduled lifecycle, inference report, and raw trial records
are retained. The private journal settlement links exact original
authorization, candidate identity, scheduler job receipt, source closure,
native mapped executable/library fingerprints measured before and after
inference, confirmed cleanup, guard record, hardware, and existing
performance report. Outcomes:

- **guarded-inference-observed:** complete actual native guarded legacy
  inference report, with exact measurement links.
- **failed-clean:** failed terminal lifecycle with confirmed owned cleanup;
  no measured quality or fabricated zero.
- **no-child:** trusted pre-executor scheduler refusal, with no runtime
  lifecycle and no native measurement.
- **unresolved:** crash, unknown cleanup, source mismatch, partial/malformed
  archive, corrupt job identity or interrupted witness. The reservation is
  not silently retried or removed; it blocks this typed research lane,
  not unrelated ordinary legacy automation. No automatic disposal.

Settlements are immutable and idempotent. A completed actual inference
report is *observational only* until independently verified effective
runtime settings, tokenizer/template, exact request and response digest
roster and other native proof required by the controlled engine-observation
schema are available. It is not a controlled cross-engine result or a
public rating; quality is unmeasured. Existing public legacy results retain
their original identity and comparison scope.

## Apple Silicon boundary

The read-only Apple Silicon review branch requires an exact external mounted
volume identity (including ownership), publisher revision/full SHA and
canonical file descriptor, real GGUF metadata, hardware and current
maximum-capacity or safe-fit choice. It never silently substitutes
safe-fit for an existing maximum-capacity preference. Current maximum
capacity uses smaller reserves than this typed bridge's conservative floor;
that incompatibility remains explicit. No model is downloaded to an internal
disk.

A genuine Darwin live bridge additionally needs independently verified
owned-child executable and loaded Mach-O library identity before and after
inference, identity of the reviewed external volume and model throughout,
actual Metal residency, unified physical-footprint high water, host
swap/page-out and pressure guard, exact PID exit/cleanup and immutable
source closure. A reviewed native helper must establish loaded mappings
from the owned process, not from a static dylib list or version label.
No runtime check is currently allowed to substitute a Linux /proc
fingerprint for that proof.

Existing valid guarded Mac inference reports remain real legacy
observations; the read-only exact lifecycle/report linkage in
`inspectLegacyMacInferenceEvidence` explicitly marks them observational,
unmeasured quality, and unavailable mapped native identity. It claims
neither a new controlled engine observation nor a new public score. The
existing Mac runtime path and public archive are unchanged.

## Verification boundary

Source tests exercise SQLite append/readback and restart, exact scope
exclusion, real scheduler lock order and pre-executor denial, stale source
and mismatched ownership, malformed/partial archive, unknown cleanup,
false quality, wrong scheduler key, fake ticket and actual CLI rejection.
These are synthetic source fixtures, not physical inference evidence.
No installed runtime, model or physical host is modified by the tests.
